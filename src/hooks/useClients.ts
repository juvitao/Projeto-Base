import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import { normalizarTelefone, type ClientFormData } from "@/lib/schemas/client";
import type { Database } from "@/integrations/supabase/types";

export type Client = Database["public"]["Tables"]["vora_clients"]["Row"];
type Saldo = Database["public"]["Views"]["vora_client_balances"]["Row"];

/** Cliente com os números que o banco calcula em vora_client_balances. */
export interface ClienteDaLista extends Client {
    total_purchased: number;
    sales_count: number;
    last_sale_at: string | null;
    open_balance: number;
    overdue_balance: number;
    overdue_count: number;
    next_due_date: string | null;
}

/** Venda do histórico da cliente, com os itens. */
export interface VendaDaCliente {
    id: string;
    sale_day: string | null;
    total_amount: number;
    payment_method: string;
    status: string;
    notes: string | null;
    open_balance: number;
    items: { name: string; quantity: number; unit_price: number }[];
}

/** Parcela da cliente como a view entrega: saldo e atraso já calculados no banco. */
export interface ParcelaDaCliente {
    id: string;
    installment_number: number | null;
    sale_display_id: number | null;
    amount_due: number;
    balance: number;
    due_date: string;
    status: string;
    is_overdue: boolean;
    days_overdue: number;
    deferral_count: number;
}

/** O telefone informado já é de outra cliente da conta. A tela oferece abrir o cadastro dela. */
export class TelefoneRepetidoError extends Error {
    constructor(public readonly existente: Client) {
        super(
            existente.archived_at
                ? `Já existe cliente com esse telefone: ${existente.name}, que está arquivada.`
                : `Já existe cliente com esse telefone: ${existente.name}.`,
        );
        this.name = "TelefoneRepetidoError";
    }
}

// As chaves levam o id da conta: cache de uma conta nunca responde por outra.
const chaveClientes = (userId: string | undefined) => ["clientes", userId] as const;
const chaveHistorico = (userId: string | undefined, clientId: string | null) => ["cliente-historico", userId, clientId] as const;

const PAGINA = 1000;

/** A API devolve no máximo 1000 linhas por chamada; uma carteira importada pode passar disso. */
async function buscarTodas<T>(buscar: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
    const todas: T[] = [];
    for (let de = 0; ; de += PAGINA) {
        const { data, error } = await buscar(de, de + PAGINA - 1);
        if (error) throw error;
        todas.push(...(data ?? []));
        if (!data || data.length < PAGINA) return todas;
    }
}

/** Todas as clientes da conta logada (ativas e arquivadas), com saldo, vencido e última compra. */
export function useClients() {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: chaveClientes(user?.id),
        enabled: !!user,
        queryFn: async (): Promise<ClienteDaLista[]> => {
            const [clientes, saldos] = await Promise.all([
                buscarTodas<Client>((de, ate) =>
                    supabase.from("vora_clients").select("*").order("name", { ascending: true }).order("id").range(de, ate)),
                buscarTodas<Saldo>((de, ate) =>
                    supabase.from("vora_client_balances").select("*").order("client_id").range(de, ate)),
            ]);
            const saldoPorCliente = new Map(saldos.map((s) => [s.client_id, s]));
            return clientes.map((c) => {
                const s = saldoPorCliente.get(c.id);
                return {
                    ...c,
                    total_purchased: Number(s?.total_purchased ?? 0),
                    sales_count: Number(s?.sales_count ?? 0),
                    last_sale_at: s?.last_sale_at ?? null,
                    open_balance: Number(s?.open_balance ?? 0),
                    overdue_balance: Number(s?.overdue_balance ?? 0),
                    overdue_count: Number(s?.overdue_count ?? 0),
                    next_due_date: s?.next_due_date ?? null,
                };
            });
        },
    });

    return {
        clients: consulta.data ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: consulta.refetch,
    };
}

/** Histórico de uma cliente: vendas com itens e parcelas, lidos das views do banco. */
export function useClientHistory(clientId: string | null) {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: chaveHistorico(user?.id, clientId),
        enabled: !!user && !!clientId,
        queryFn: async (): Promise<{ sales: VendaDaCliente[]; receivables: ParcelaDaCliente[] }> => {
            const [vendas, parcelas] = await Promise.all([
                supabase
                    .from("vora_sales_view")
                    .select("id, sale_day, total_amount, payment_method, status, notes, open_balance")
                    .eq("client_id", clientId!)
                    .order("sale_date", { ascending: false }),
                supabase
                    .from("vora_receivables_view")
                    .select("id, installment_number, sale_display_id, amount_due, balance, due_date, status, is_overdue, days_overdue, deferral_count")
                    .eq("client_id", clientId!)
                    .order("due_date", { ascending: true }),
            ]);
            if (vendas.error) throw vendas.error;
            if (parcelas.error) throw parcelas.error;

            const idsDasVendas = vendas.data.map((v) => v.id).filter((id): id is string => !!id);
            let itens: { sale_id: string | null; name: string; quantity: number; unit_price: number }[] = [];
            if (idsDasVendas.length > 0) {
                const resposta = await supabase.from("vora_sale_items").select("sale_id, name, quantity, unit_price").in("sale_id", idsDasVendas);
                if (resposta.error) throw resposta.error;
                itens = resposta.data;
            }

            return {
                sales: vendas.data.map((v) => ({
                    id: v.id ?? "",
                    sale_day: v.sale_day,
                    total_amount: Number(v.total_amount ?? 0),
                    payment_method: v.payment_method ?? "",
                    status: v.status ?? "active",
                    notes: v.notes,
                    open_balance: Number(v.open_balance ?? 0),
                    items: itens
                        .filter((i) => i.sale_id === v.id)
                        .map((i) => ({ name: i.name, quantity: Number(i.quantity), unit_price: Number(i.unit_price) })),
                })),
                receivables: parcelas.data.map((p) => ({
                    id: p.id ?? "",
                    installment_number: p.installment_number,
                    sale_display_id: p.sale_display_id,
                    amount_due: Number(p.amount_due ?? 0),
                    balance: Number(p.balance ?? 0),
                    due_date: p.due_date ?? "",
                    status: p.status ?? "pending",
                    is_overdue: !!p.is_overdue,
                    days_overdue: Number(p.days_overdue ?? 0),
                    deferral_count: Number(p.deferral_count ?? 0),
                })),
            };
        },
    });

    return {
        sales: consulta.data?.sales ?? [],
        receivables: consulta.data?.receivables ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: consulta.refetch,
    };
}

/** Campo opcional vazio vai nulo para o banco. O dono não vai aqui: o banco grava auth.uid() sozinho. */
function paraOBanco(dados: ClientFormData) {
    return {
        name: dados.name,
        phone: dados.phone,
        email: dados.email || null,
        address: dados.address || null,
        birth_date: dados.birth_date || null,
        notes: dados.notes || null,
    };
}

/** O banco recusa telefone repetido pelo índice único (23505); aqui só descobrimos de quem ele é. */
async function comDonaDoTelefone(erro: { code?: string }, telefone: string): Promise<unknown> {
    const normalizado = normalizarTelefone(telefone);
    if (erro.code !== "23505" || !normalizado) return erro;
    const { data } = await supabase.from("vora_clients").select("*").eq("phone_normalized", normalizado).maybeSingle();
    return data ? new TelefoneRepetidoError(data) : erro;
}

/** Único caminho de cadastro e edição: tela de clientes, ficha da cliente e cadastro durante a venda. */
export function useSaveClient() {
    const { user } = useAuth();
    const cache = useQueryClient();

    const mutacao = useMutation({
        mutationFn: async ({ id, dados }: { id?: string; dados: ClientFormData }): Promise<Client> => {
            const linha = paraOBanco(dados);
            const { data, error } = id
                ? await supabase.from("vora_clients").update(linha).eq("id", id).select().single()
                : await supabase.from("vora_clients").insert(linha).select().single();
            if (error) throw await comDonaDoTelefone(error, dados.phone);
            return data;
        },
        // Devolve a promessa: quem salvou só segue depois de a lista estar atualizada
        onSuccess: () => cache.invalidateQueries({ queryKey: chaveClientes(user?.id) }),
    });

    return { saveClient: mutacao.mutateAsync, isSaving: mutacao.isPending };
}

/** Grava só a anotação da ficha da cliente. */
export function useSaveClientNotes() {
    const { user } = useAuth();
    const cache = useQueryClient();

    const mutacao = useMutation({
        mutationFn: async ({ id, notes }: { id: string; notes: string }) => {
            const { error } = await supabase.from("vora_clients").update({ notes: notes.trim() || null }).eq("id", id);
            if (error) throw error;
        },
        onSuccess: () => cache.invalidateQueries({ queryKey: chaveClientes(user?.id) }),
    });

    return { saveNotes: mutacao.mutateAsync, isSavingNotes: mutacao.isPending };
}

/** Arquivar é gravar archived_at; reativar é limpar. O status é derivado por gatilho no banco. */
export function useArchiveClient() {
    const { user } = useAuth();
    const cache = useQueryClient();

    const mutacao = useMutation({
        mutationFn: async ({ id, arquivar }: { id: string; arquivar: boolean }) => {
            const { error } = await supabase
                .from("vora_clients")
                .update({ archived_at: arquivar ? new Date().toISOString() : null })
                .eq("id", id);
            if (error) throw error;
        },
        onSuccess: () => cache.invalidateQueries({ queryKey: chaveClientes(user?.id) }),
    });

    return { archiveClient: mutacao.mutateAsync, isArchiving: mutacao.isPending };
}

/** Importação em lote: quem decide o que é repetido é o banco, que devolve só as duas contagens. */
export function useImportClients() {
    const { user } = useAuth();
    const cache = useQueryClient();

    const mutacao = useMutation({
        mutationFn: async (linhas: ClientFormData[]): Promise<{ importados: number; ignorados: number }> => {
            const total = { importados: 0, ignorados: 0 };
            // O banco aceita até 1000 por chamada. Lote seguinte já enxerga o que o anterior gravou.
            for (let de = 0; de < linhas.length; de += PAGINA) {
                const { data, error } = await supabase.rpc("vora_importar_clientes", { p_clients: linhas.slice(de, de + PAGINA) });
                if (error) throw error;
                total.importados += data[0]?.importados ?? 0;
                total.ignorados += data[0]?.ignorados ?? 0;
            }
            return total;
        },
        // Um lote pode ter entrado antes de outro falhar: a lista se atualiza nos dois casos
        onSettled: () => cache.invalidateQueries({ queryKey: chaveClientes(user?.id) }),
    });

    return { importClients: mutacao.mutateAsync, isImporting: mutacao.isPending };
}
