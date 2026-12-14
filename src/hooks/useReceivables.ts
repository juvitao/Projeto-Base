import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import { invalidarDinheiro } from "@/lib/queryClient";
import { formatDateBR } from "@/lib/dateUtils";
import type { Database } from "@/integrations/supabase/types";
import type { PostponeData, ReceivableFormData, ReceivePaymentData, ReparcelData } from "@/lib/schemas/receivable";

type NovaParcela = Database["public"]["Tables"]["vora_receivables"]["Insert"];

/** Parcela como a vora_receivables_view entrega: saldo, atraso e adiamento calculados no banco. */
export interface Parcela {
    id: string;
    client_id: string | null;
    client_name: string;
    client_phone: string | null;
    sale_id: string | null;
    sale_display_id: number | null;
    installment_number: number | null;
    products: string | null;
    notes: string | null;
    amount_due: number;
    amount_paid: number;
    balance: number;
    due_date: string;
    original_due_date: string;
    status: "pending" | "paid" | "cancelled";
    is_overdue: boolean;
    days_overdue: number;
    is_deferred: boolean;
    deferral_count: number;
    last_deferral_reason: string | null;
}

export type SituacaoDaParcela = "paga" | "cancelada" | "atrasada" | "parcial" | "em_dia";

/** Situação para a tela. Nada aqui é gravado: o atraso vem pronto da view. */
export function situacaoDaParcela(p: Pick<Parcela, "status" | "is_overdue" | "amount_paid">): SituacaoDaParcela {
    if (p.status === "paid") return "paga";
    if (p.status === "cancelled") return "cancelada";
    if (p.is_overdue) return "atrasada";
    return p.amount_paid > 0 ? "parcial" : "em_dia";
}

/** "Parcela 2, venda #14" ou "Cobrança avulsa". */
export function tituloDaParcela(p: Parcela): string {
    if (!p.sale_id) return "Cobrança avulsa";
    return `Parcela ${p.installment_number ?? 1}, venda #${p.sale_display_id}`;
}

/** "Vence 12/01", "Venceu há 5 dias", "Combinado até 20/12". */
export function prazoDaParcela(p: Parcela): string {
    if (p.status !== "pending") return `Vencimento ${formatDateBR(p.due_date)}`;
    if (p.is_overdue) return p.days_overdue === 1 ? "Venceu ontem" : `Venceu há ${p.days_overdue} dias`;
    if (p.is_deferred) return `Combinado até ${formatDateBR(p.due_date).slice(0, 5)}`;
    return `Vence ${formatDateBR(p.due_date)}`;
}

/** Todas as parcelas da conta logada, por vencimento. */
export function useReceivables() {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["cobrancas", user?.id],
        enabled: !!user,
        queryFn: async (): Promise<Parcela[]> => {
            const { data, error } = await supabase
                .from("vora_receivables_view")
                .select("*")
                .order("due_date", { ascending: true });
            if (error) throw error;
            return data.map((p) => ({
                id: p.id ?? "",
                client_id: p.client_id,
                client_name: p.client_name ?? "",
                client_phone: p.client_phone,
                sale_id: p.sale_id,
                sale_display_id: p.sale_display_id,
                installment_number: p.installment_number,
                products: p.products,
                notes: p.notes,
                amount_due: Number(p.amount_due ?? 0),
                amount_paid: Number(p.amount_paid ?? 0),
                balance: Number(p.balance ?? 0),
                due_date: p.due_date ?? "",
                original_due_date: p.original_due_date ?? p.due_date ?? "",
                status: p.status === "paid" || p.status === "cancelled" ? p.status : "pending",
                is_overdue: !!p.is_overdue,
                days_overdue: Number(p.days_overdue ?? 0),
                is_deferred: !!p.is_deferred,
                deferral_count: Number(p.deferral_count ?? 0),
                last_deferral_reason: p.last_deferral_reason,
            }));
        },
    });

    return {
        receivables: consulta.data ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: consulta.refetch,
    };
}

export interface RecebimentoDaParcela {
    id: string;
    amount: number;
    payment_method: string;
    paid_on: string;
}

export interface AdiamentoDaParcela {
    id: string;
    previous_due_date: string;
    new_due_date: string;
    reason: string;
    created_at: string;
}

/** O que já entrou e o que já foi combinado numa parcela (tabelas só de leitura). */
export function useReceivableHistory(receivableId: string | null) {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["parcela-historico", user?.id, receivableId],
        enabled: !!user && !!receivableId,
        queryFn: async (): Promise<{ payments: RecebimentoDaParcela[]; deferrals: AdiamentoDaParcela[] }> => {
            const [recebimentos, adiamentos] = await Promise.all([
                supabase
                    .from("vora_receivable_payments")
                    .select("id, amount, payment_method, paid_on")
                    .eq("receivable_id", receivableId!)
                    .order("created_at", { ascending: true }),
                supabase
                    .from("vora_receivable_deferrals")
                    .select("id, previous_due_date, new_due_date, reason, created_at")
                    .eq("receivable_id", receivableId!)
                    .order("created_at", { ascending: true }),
            ]);
            if (recebimentos.error) throw recebimentos.error;
            if (adiamentos.error) throw adiamentos.error;
            return {
                payments: recebimentos.data.map((r) => ({ ...r, amount: Number(r.amount) })),
                deferrals: adiamentos.data,
            };
        },
    });

    return {
        payments: consulta.data?.payments ?? [],
        deferrals: consulta.data?.deferrals ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: consulta.refetch,
    };
}

/** Escritas das cobranças. Receber, estornar e adiar são RPCs: o caixa muda junto, no banco. */
export function useReceivableActions() {
    const { user } = useAuth();
    const receber = useMutation({
        mutationFn: async (dados: ReceivePaymentData & { receivable_id: string }) => {
            const { error } = await supabase.rpc("vora_receber_parcela", {
                p_receivable_id: dados.receivable_id,
                p_amount: dados.amount,
                p_payment_method: dados.payment_method,
                p_paid_on: dados.paid_on,
            });
            if (error) throw error;
        },
        onSuccess: invalidarDinheiro,
    });

    const estornar = useMutation({
        mutationFn: async (paymentId: string) => {
            const { error } = await supabase.rpc("vora_estornar_recebimento", { p_payment_id: paymentId });
            if (error) throw error;
        },
        onSuccess: invalidarDinheiro,
    });

    const adiar = useMutation({
        mutationFn: async (dados: PostponeData & { receivable_id: string }): Promise<string> => {
            const { data, error } = await supabase.rpc("vora_adiar_parcela", {
                p_receivable_id: dados.receivable_id,
                p_days: dados.days,
                p_reason: dados.reason,
            });
            if (error) throw error;
            return data;
        },
        onSuccess: invalidarDinheiro,
    });

    const reparcelar = useMutation({
        mutationFn: async (dados: ReparcelData & { receivable_ids: string[] }) => {
            const { error } = await supabase.rpc("vora_reparcelar", {
                p_receivable_ids: dados.receivable_ids,
                p_parcelas: dados.parcelas,
                p_primeiro_vencimento: dados.primeiro_vencimento,
                p_reason: dados.reason,
            });
            if (error) throw error;
        },
        onSuccess: invalidarDinheiro,
    });

    const criarAvulsas = useMutation({
        // O nome é gravado junto só para exibição; quem liga a parcela à cliente é o client_id.
        mutationFn: async (parcelas: (ReceivableFormData & { client_name: string })[]) => {
            if (!user) throw { status: 401 };
            // original_due_date não vai: o banco não deixa o front gravar essa coluna e o gatilho
            // vora_receivables_data_original copia o vencimento. O tipo gerado ainda a exige, daí o cast.
            const linhas: Omit<NovaParcela, "original_due_date">[] = parcelas.map((p) => ({
                user_id: user.id,
                client_id: p.client_id,
                client_name: p.client_name,
                products: p.products,
                amount_due: p.amount_due,
                due_date: p.due_date,
                notes: p.notes,
            }));
            const { error } = await supabase.from("vora_receivables").insert(linhas as NovaParcela[]);
            if (error) throw error;
        },
        onSuccess: invalidarDinheiro,
    });

    const excluirAvulsa = useMutation({
        mutationFn: async (id: string) => {
            // O banco só deixa apagar parcela sem venda e sem nada recebido
            const { data, error } = await supabase.from("vora_receivables").delete().eq("id", id).select("id");
            if (error) throw error;
            if (data.length === 0) throw { code: "PGRST116" };
        },
        onSuccess: invalidarDinheiro,
    });

    return {
        receivePayment: receber.mutateAsync,
        reversePayment: estornar.mutateAsync,
        postpone: adiar.mutateAsync,
        reparcel: reparcelar.mutateAsync,
        createLooseReceivables: criarAvulsas.mutateAsync,
        deleteLooseReceivable: excluirAvulsa.mutateAsync,
        isReversing: estornar.isPending,
    };
}
