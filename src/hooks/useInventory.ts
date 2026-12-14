import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import { invalidarDinheiro, queryClient } from "@/lib/queryClient";
import { getTodayStringInBrazil, ultimoDiaDoMes } from "@/lib/dateUtils";
import type { StockAdjustData, StockEditData, StockEntryData } from "@/lib/schemas/stockEntry";
import type { Database } from "@/integrations/supabase/types";

type Brand = Database["public"]["Tables"]["master_brands"]["Row"];

/** Item como a vora_inventory_view entrega: nome, marca, aviso de pouco estoque e de validade já calculados no banco. */
export interface ItemDeEstoque {
    id: string;
    master_product_id: string;
    product_name: string;
    category: string | null;
    brand_id: string | null;
    brand_name: string | null;
    quantity: number;
    min_quantity: number;
    cost_price: number;
    sale_price: number;
    expires_on: string | null;
    archived_at: string | null;
    is_low_stock: boolean;
    expiry_status: "ok" | "vence_em_30_dias" | "vencido";
}

export interface MovimentoDeEstoque {
    id: string;
    kind: "entrada" | "saida_venda" | "estorno_venda" | "ajuste";
    quantity_delta: number;
    unit_cost: number;
    reason: string | null;
    created_at: string;
}

/** Catálogo comum mais o que é da própria conta: o que a entrada de estoque aceita. */
const catalogoVisivel = (uid: string) => `user_id.is.null,user_id.eq.${uid}`;

// ─── Marcas ───
export function useBrands() {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["marcas", user?.id],
        enabled: !!user,
        queryFn: async (): Promise<Brand[]> => {
            const { data, error } = await supabase
                .from("master_brands")
                .select("*")
                .or(catalogoVisivel(user!.id))
                .order("name");
            if (error) throw error;
            return data;
        },
    });

    const createBrand = async (name: string) => {
        const { data, error } = await supabase
            .from("master_brands")
            .insert({ name, is_custom: true })
            .select()
            .single();
        if (error) throw error;
        await queryClient.invalidateQueries({ queryKey: ["marcas"] });
        return data;
    };

    return {
        brands: consulta.data ?? [],
        error: consulta.error ? traduzErro(consulta.error) : null,
        fetchBrands: () => { consulta.refetch(); },
        createBrand,
    };
}

/** Produtos de uma marca, para sugerir o nome na entrada e não cadastrar o mesmo produto duas vezes. */
export function useBrandProducts(brandId: string) {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["produtos-da-marca", user?.id, brandId],
        enabled: !!user && !!brandId,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("master_products")
                .select("id, name, category")
                .eq("brand_id", brandId)
                .or(catalogoVisivel(user!.id))
                .order("name");
            if (error) throw error;
            return data;
        },
    });
    return { products: consulta.data ?? [], error: consulta.error ? traduzErro(consulta.error) : null };
}

// ─── Estoque ───
/** Estoque da conta logada, com os arquivados (quem consome filtra por archived_at). */
export function useInventory() {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["estoque", user?.id],
        enabled: !!user,
        queryFn: async (): Promise<ItemDeEstoque[]> => {
            const { data, error } = await supabase
                .from("vora_inventory_view")
                .select("id, master_product_id, product_name, category, brand_id, brand_name, quantity, min_quantity, cost_price, sale_price, expires_on, archived_at, is_low_stock, expiry_status")
                .order("product_name");
            if (error) throw error;
            return data.map((i) => ({
                id: i.id ?? "",
                master_product_id: i.master_product_id ?? "",
                product_name: i.product_name ?? "Produto",
                category: i.category,
                brand_id: i.brand_id,
                brand_name: i.brand_name,
                quantity: i.quantity ?? 0,
                min_quantity: i.min_quantity ?? 0,
                cost_price: Number(i.cost_price ?? 0),
                sale_price: Number(i.sale_price ?? 0),
                expires_on: i.expires_on,
                archived_at: i.archived_at,
                is_low_stock: i.is_low_stock ?? false,
                expiry_status: (i.expiry_status ?? "ok") as ItemDeEstoque["expiry_status"],
            }));
        },
    });
    return {
        inventory: consulta.data ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: () => { consulta.refetch(); },
    };
}

/** Movimentações de um item: entrada, venda, venda desfeita e ajuste, da mais nova para a mais antiga. */
export function useStockHistory(inventoryId: string) {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["estoque-historico", user?.id, inventoryId],
        enabled: !!user && !!inventoryId,
        queryFn: async (): Promise<MovimentoDeEstoque[]> => {
            const { data, error } = await supabase
                .from("vora_inventory_movements")
                .select("id, kind, quantity_delta, unit_cost, reason, created_at")
                .eq("inventory_id", inventoryId)
                .order("created_at", { ascending: false });
            if (error) throw error;
            return data.map((m) => ({ ...m, kind: m.kind as MovimentoDeEstoque["kind"], unit_cost: Number(m.unit_cost) }));
        },
    });
    return {
        movements: consulta.data ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: () => { consulta.refetch(); },
    };
}

/** Acha o produto pelo nome dentro da marca (sem olhar maiúscula) ou cadastra um particular. */
async function garantirProduto(uid: string, dados: StockEntryData): Promise<string> {
    if ("master_product_id" in dados) return dados.master_product_id;

    const { data: existentes, error } = await supabase
        .from("master_products")
        .select("id, name")
        .eq("brand_id", dados.brand_id)
        .or(catalogoVisivel(uid));
    if (error) throw error;
    const igual = existentes.find((p) => p.name.trim().toLowerCase() === dados.product_name.toLowerCase());
    if (igual) return igual.id;

    const { data: novo, error: erroNovo } = await supabase
        .from("master_products")
        .insert({
            brand_id: dados.brand_id,
            name: dados.product_name,
            category: dados.category || null,
            suggested_price: dados.sale_price,
            is_custom: true,
        })
        .select("id")
        .single();
    if (erroNovo) throw erroNovo;
    return novo.id;
}

/**
 * Escritas do estoque. Quantidade só muda pelas RPCs (entrada e ajuste), que gravam a
 * movimentação; preço, mínimo, validade e arquivamento são update direto, liberado pelo banco.
 */
export function useInventoryActions() {
    const { user } = useAuth();
    const aoTerminar = { onSuccess: invalidarDinheiro };

    const registerStockEntry = useMutation({
        ...aoTerminar,
        mutationFn: async (dados: StockEntryData) => {
            if (!user) throw new Error("Sessão expirada. Entre de novo.");
            const produtoId = await garantirProduto(user.id, dados);
            const { error } = await supabase.rpc("vora_entrada_estoque", {
                p_master_product_id: produtoId,
                p_quantity: dados.quantity,
                p_unit_cost: dados.unit_cost,
                p_sale_price: dados.sale_price,
                p_expires_on: dados.expires_month ? ultimoDiaDoMes(dados.expires_month) : undefined,
                p_min_quantity: dados.min_quantity ?? undefined,
                p_registrar_despesa: dados.registrar_despesa,
                p_payment_method: dados.registrar_despesa ? dados.payment_method ?? undefined : undefined,
                p_entry_date: dados.entry_date,
            });
            if (error) throw error;
        },
    });

    const adjustStock = useMutation({
        ...aoTerminar,
        mutationFn: async ({ inventoryId, dados }: { inventoryId: string; dados: StockAdjustData }) => {
            const { error } = await supabase.rpc("vora_ajustar_estoque", {
                p_inventory_id: inventoryId,
                p_new_quantity: dados.new_quantity,
                p_reason: dados.reason,
            });
            if (error) throw error;
        },
    });

    const updateItem = useMutation({
        ...aoTerminar,
        mutationFn: async ({ inventoryId, dados }: { inventoryId: string; dados: StockEditData }) => {
            const { error } = await supabase
                .from("vora_inventory")
                .update({
                    cost_price: dados.cost_price,
                    sale_price: dados.sale_price,
                    min_quantity: dados.min_quantity,
                    expires_on: dados.expires_on,
                    updated_at: new Date().toISOString(),
                })
                .eq("id", inventoryId);
            if (error) throw error;
        },
    });

    const archiveItem = useMutation({
        ...aoTerminar,
        mutationFn: async (inventoryId: string) => {
            const { error } = await supabase
                .from("vora_inventory")
                .update({ archived_at: new Date().toISOString() })
                .eq("id", inventoryId);
            if (error) throw error;
        },
    });

    /**
     * Cadastro rápido, feito no meio da venda: nome, quantas tem, preço e (se souber) o custo.
     * Entra sem marca ("Sem marca") e sem lançar despesa, porque o produto já está na mão dela.
     * Devolve o item de estoque pronto para ir para a venda.
     */
    const quickAdd = useMutation({
        mutationFn: async (dados: { name: string; quantity: number; sale_price: number; cost_price: number }): Promise<ItemDeEstoque> => {
            if (!user) throw new Error("Sessão expirada. Entre de novo.");
            const { data: marcas, error: erroMarca } = await supabase
                .from("master_brands")
                .select("id")
                .eq("name", "Sem marca")
                .or(catalogoVisivel(user.id))
                .limit(1);
            if (erroMarca) throw erroMarca;
            let brandId = marcas[0]?.id;
            if (!brandId) {
                const { data: nova, error } = await supabase.from("master_brands").insert({ name: "Sem marca", is_custom: true }).select("id").single();
                if (error) throw error;
                brandId = nova.id;
            }
            const produtoId = await garantirProduto(user.id, {
                brand_id: brandId,
                product_name: dados.name,
                category: "",
                quantity: dados.quantity,
                unit_cost: dados.cost_price,
                sale_price: dados.sale_price,
                expires_month: null,
                min_quantity: null,
                entry_date: getTodayStringInBrazil(),
                registrar_despesa: false,
                payment_method: null,
            });
            const { data: inventoryId, error } = await supabase.rpc("vora_entrada_estoque", {
                p_master_product_id: produtoId,
                p_quantity: dados.quantity,
                p_unit_cost: dados.cost_price,
                p_sale_price: dados.sale_price,
                p_registrar_despesa: false,
            });
            if (error) throw error;
            await invalidarDinheiro();
            const { data: item, error: erroItem } = await supabase.from("vora_inventory").select("quantity, sale_price").eq("id", inventoryId).single();
            if (erroItem) throw erroItem;
            return {
                id: inventoryId,
                master_product_id: produtoId,
                product_name: dados.name,
                quantity: item.quantity,
                sale_price: Number(item.sale_price),
            } as ItemDeEstoque;
        },
    });

    return { registerStockEntry, adjustStock, updateItem, archiveItem, quickAdd };
}
