import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import { invalidarDinheiro } from "@/lib/queryClient";
import { formatBRL } from "@/lib/financial-utils";
import type { CreateSalePayload } from "@/lib/schemas/sale";

export interface ItemDaVenda {
    id: string;
    name: string;
    quantity: number;
    unit_price: number;
    cost_price: number;
    inventory_id: string | null;
}

/** Venda como a vora_sales_view entrega: lucro, margem, recebido e saldo já calculados no banco. */
export interface Venda {
    id: string;
    display_id: number | null;
    client_id: string | null;
    client_name: string | null;
    sale_day: string;
    payment_method: string;
    status: "active" | "cancelled";
    cancel_reason: string | null;
    notes: string | null;
    discount: number;
    total_amount: number;
    down_payment: number;
    installments: number;
    profit: number;
    margin_percent: number | null;
    items_without_cost: number;
    received: number;
    open_balance: number;
    items: ItemDaVenda[];
}

/** O que o cancelamento desfaz, dito em números antes de confirmar. */
export function efeitosDeDesfazer(sale: Venda): string[] {
    const pecas = sale.items.filter((i) => i.inventory_id).reduce((s, i) => s + i.quantity, 0);
    const efeitos: string[] = [];
    if (pecas > 0) efeitos.push(pecas === 1 ? "volta 1 item para o estoque" : `voltam ${pecas} itens para o estoque`);
    if (sale.open_balance > 0) efeitos.push(`as parcelas em aberto (${formatBRL(sale.open_balance)}) deixam de ser cobradas`);
    return efeitos;
}

/** Vendas da conta logada, da mais nova para a mais antiga, com os itens. */
export function useSales() {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["vendas", user?.id],
        enabled: !!user,
        queryFn: async (): Promise<Venda[]> => {
            const { data: vendas, error } = await supabase
                .from("vora_sales_view")
                .select("*")
                .order("sale_date", { ascending: false });
            if (error) throw error;
            if (vendas.length === 0) return [];

            const { data: itens, error: erroItens } = await supabase
                .from("vora_sale_items")
                .select("id, sale_id, name, quantity, unit_price, cost_price, inventory_id")
                .in("sale_id", vendas.map((v) => v.id).filter((id): id is string => !!id));
            if (erroItens) throw erroItens;

            return vendas.map((v) => ({
                id: v.id ?? "",
                display_id: v.display_id,
                client_id: v.client_id,
                client_name: v.client_name,
                sale_day: v.sale_day ?? "",
                payment_method: v.payment_method ?? "",
                status: v.status === "cancelled" ? "cancelled" : "active",
                cancel_reason: v.cancel_reason,
                notes: v.notes,
                discount: Number(v.discount ?? 0),
                total_amount: Number(v.total_amount ?? 0),
                down_payment: Number(v.down_payment ?? 0),
                installments: Number(v.installments ?? 1),
                profit: Number(v.profit ?? 0),
                margin_percent: v.margin_percent == null ? null : Number(v.margin_percent),
                items_without_cost: Number(v.items_without_cost ?? 0),
                received: Number(v.received ?? 0),
                open_balance: Number(v.open_balance ?? 0),
                items: itens
                    .filter((i) => i.sale_id === v.id)
                    .map((i) => ({
                        id: i.id,
                        name: i.name,
                        quantity: Number(i.quantity),
                        unit_price: Number(i.unit_price),
                        cost_price: Number(i.cost_price ?? 0),
                        inventory_id: i.inventory_id,
                    })),
            }));
        },
    });

    return {
        sales: consulta.data ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: consulta.refetch,
    };
}

/**
 * Escritas da venda. Tudo passa por RPC: estoque, caixa e parcelas mudam juntos no banco,
 * numa transação só. O dono é sempre quem está logado (o front não manda id de conta).
 */
export function useSaleActions() {
    const criar = useMutation({
        mutationFn: async (venda: CreateSalePayload): Promise<string> => {
            const { data, error } = await supabase.rpc("vora_criar_venda", {
                p_client_id: venda.client_id,
                p_sale_date: venda.sale_date,
                p_payment_method: venda.payment_method,
                p_discount: venda.discount,
                p_items: venda.items,
                p_installments: venda.installments,
                p_down_payment: venda.down_payment,
                p_down_payment_method: venda.down_payment_method ?? undefined,
                p_notes: venda.notes ?? undefined,
            });
            if (error) throw error;
            return data;
        },
        onSuccess: invalidarDinheiro,
    });

    const cancelar = useMutation({
        mutationFn: async (dados: { id: string; reason: string; devolver_dinheiro: boolean }) => {
            const { error } = await supabase.rpc("vora_cancelar_venda", {
                p_sale_id: dados.id,
                p_reason: dados.reason,
                p_devolver_dinheiro: dados.devolver_dinheiro,
            });
            if (error) throw error;
        },
        onSuccess: invalidarDinheiro,
    });

    const excluir = useMutation({
        mutationFn: async (id: string) => {
            const { error } = await supabase.rpc("vora_excluir_venda", { p_sale_id: id });
            if (error) throw error;
        },
        onSuccess: invalidarDinheiro,
    });

    const salvarObservacao = useMutation({
        mutationFn: async (dados: { id: string; notes: string }) => {
            // Única coluna da venda que o banco deixa alterar direto (RLS + gatilho)
            const { data, error } = await supabase
                .from("vora_sales")
                .update({ notes: dados.notes.trim() || null })
                .eq("id", dados.id)
                .select("id");
            if (error) throw error;
            if (data.length === 0) throw { code: "PGRST116" };
        },
        onSuccess: invalidarDinheiro,
    });

    /** Custo que ficou faltando num item vendido fora do estoque. Lucro e margem se recalculam no banco. */
    const definirCusto = useMutation({
        mutationFn: async (dados: { itemId: string; cost: number }) => {
            const { error } = await supabase.rpc("vora_definir_custo_item", { p_item_id: dados.itemId, p_cost: dados.cost });
            if (error) throw error;
        },
        onSuccess: invalidarDinheiro,
    });

    /** Mais produto numa venda já feita: itens, estoque, total e o dinheiro do acréscimo mudam juntos no banco. */
    const acrescentar = useMutation({
        mutationFn: async (dados: { saleId: string; items: { inventory_id: string | null; name: string; quantity: number; unit_price: number; cost_price?: number }[]; payment_method: string; due_date?: string }) => {
            const { error } = await supabase.rpc("vora_adicionar_itens_venda", {
                p_sale_id: dados.saleId,
                p_items: dados.items,
                p_payment_method: dados.payment_method,
                p_due_date: dados.due_date,
            });
            if (error) throw error;
        },
        onSuccess: invalidarDinheiro,
    });

    /** Edição completa: troca itens, forma de pagamento, desconto, parcelas. Dinheiro já recebido é preservado. */
    const editar = useMutation({
        mutationFn: async (dados: {
            saleId: string;
            items: { inventory_id: string | null; name: string; quantity: number; unit_price: number; cost_price?: number }[];
            payment_method: string;
            discount: number;
            installments?: { amount: number; due_date: string }[];
            down_payment?: number;
            down_payment_method?: string;
            notes?: string;
        }) => {
            const { error } = await supabase.rpc("vora_editar_venda", {
                p_sale_id: dados.saleId,
                p_items: dados.items,
                p_payment_method: dados.payment_method,
                p_discount: dados.discount,
                p_installments: dados.installments ?? null,
                p_down_payment: dados.down_payment ?? 0,
                p_down_payment_method: dados.down_payment_method ?? null,
                p_notes: dados.notes ?? null,
            });
            if (error) throw error;
        },
        onSuccess: invalidarDinheiro,
    });

    return {
        addItems: acrescentar.mutateAsync,
        isAddingItems: acrescentar.isPending,
        editSale: editar.mutateAsync,
        isEditing: editar.isPending,
        setItemCost: definirCusto.mutateAsync,
        isSettingCost: definirCusto.isPending,
        createSale: criar.mutateAsync,
        cancelSale: cancelar.mutateAsync,
        deleteSale: excluir.mutateAsync,
        saveSaleNotes: salvarObservacao.mutateAsync,
        isCancelling: cancelar.isPending,
        isDeleting: excluir.isPending,
        isSavingNotes: salvarObservacao.isPending,
    };
}
