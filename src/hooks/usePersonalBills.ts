import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import { queryClient } from "@/lib/queryClient";
import { addDays, getTodayStringInBrazil } from "@/lib/dateUtils";
import type { PersonalBillFormData } from "@/lib/schemas/personalBill";
import type { Database } from "@/integrations/supabase/types";

export type ContaPessoal = Database["public"]["Tables"]["vora_personal_bills"]["Row"];

/** Quantos dias à frente contam como "esta semana". */
export const DIAS_DA_SEMANA_DE_CONTAS = 7;

export type SituacaoDaConta = "paga" | "atrasada" | "esta_semana" | "depois";

export function situacaoDaConta(conta: ContaPessoal, hoje = getTodayStringInBrazil()): SituacaoDaConta {
    if (conta.paid_at) return "paga";
    if (conta.due_date < hoje) return "atrasada";
    if (conta.due_date <= addDays(hoje, DIAS_DA_SEMANA_DE_CONTAS)) return "esta_semana";
    return "depois";
}

/** Aviso da semana: o que está atrasado e o que vence nos próximos 7 dias. */
export function avisoDaSemana(contas: ContaPessoal[]) {
    const hoje = getTodayStringInBrazil();
    const aviso = { atrasadas: 0, totalAtrasado: 0, daSemana: 0, totalDaSemana: 0 };
    for (const conta of contas) {
        const situacao = situacaoDaConta(conta, hoje);
        if (situacao === "atrasada") {
            aviso.atrasadas += 1;
            aviso.totalAtrasado += conta.amount;
        } else if (situacao === "esta_semana") {
            aviso.daSemana += 1;
            aviso.totalDaSemana += conta.amount;
        }
    }
    return aviso;
}

/**
 * Contas pessoais da conta logada. Não lê nem grava nada do caixa da loja:
 * a tabela é só vora_personal_bills, e o banco só devolve as da própria conta (RLS).
 */
export function usePersonalBills() {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["contas-pessoais", user?.id],
        enabled: !!user,
        queryFn: async (): Promise<ContaPessoal[]> => {
            const { data, error } = await supabase
                .from("vora_personal_bills")
                .select("*")
                .order("due_date", { ascending: true })
                .order("created_at", { ascending: true });
            if (error) throw error;
            return data;
        },
    });
    return {
        bills: consulta.data ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: () => { consulta.refetch(); },
    };
}

/** Escritas das contas pessoais. Cada uma lança o erro do banco para a tela mostrar. */
export function usePersonalBillActions() {
    const recarregar = () => queryClient.invalidateQueries({ queryKey: ["contas-pessoais"] });

    /** Cadastra uma conta ou, com id, altera uma que já existe. */
    const saveBill = async (dados: PersonalBillFormData, id?: string) => {
        // O dia da repetição acompanha o vencimento escolhido; é dele que o banco tira a conta do mês seguinte
        const valores = {
            ...dados,
            recurrence_day: dados.recurrence === "mensal" ? Number(dados.due_date.slice(8, 10)) : null,
        };
        const { error } = id
            ? await supabase.from("vora_personal_bills").update(valores).eq("id", id)
            : await supabase.from("vora_personal_bills").insert(valores);
        if (error) throw error;
        await recarregar();
    };

    /** Marca como paga pelo banco. Se a conta é mensal, o banco cria a do mês seguinte e devolve o id dela. */
    const payBill = async (id: string, paidOn: string): Promise<{ criouProxima: boolean }> => {
        const { data, error } = await supabase.rpc("vora_pagar_conta_pessoal", { p_bill_id: id, p_paid_on: paidOn });
        if (error) throw error;
        await recarregar();
        return { criouProxima: !!data };
    };

    /** Desfaz um "Paguei" dado por engano. A conta do mês seguinte, se já nasceu, continua lá. */
    const unpayBill = async (id: string) => {
        const { error } = await supabase.from("vora_personal_bills").update({ paid_at: null }).eq("id", id);
        if (error) throw error;
        await recarregar();
    };

    const deleteBill = async (id: string) => {
        const { error } = await supabase.from("vora_personal_bills").delete().eq("id", id);
        if (error) throw error;
        await recarregar();
    };

    return { saveBill, payBill, unpayBill, deleteBill };
}
