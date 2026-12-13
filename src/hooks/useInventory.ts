import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import type { Database } from "@/integrations/supabase/types";

type Brand = Database["public"]["Tables"]["master_brands"]["Row"];
type MasterProduct = Database["public"]["Tables"]["master_products"]["Row"];
type InventoryItem = Database["public"]["Tables"]["vora_inventory"]["Row"];

export interface InventoryWithProduct extends InventoryItem {
    master_product?: MasterProduct & { brand?: Brand };
}

// ─── Marcas ───
export function useBrands() {
    const [brands, setBrands] = useState<Brand[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchBrands = useCallback(async () => {
        setIsLoading(true);
        const { data, error: erro } = await supabase.from("master_brands").select("*").order("name");
        setError(erro ? traduzErro(erro) : null);
        setBrands(data ?? []);
        setIsLoading(false);
    }, []);

    useEffect(() => { fetchBrands(); }, [fetchBrands]);

    const createBrand = async (name: string) => {
        const { data, error: erro } = await supabase
            .from("master_brands")
            .insert({ name, is_custom: true })
            .select()
            .single();
        if (erro) throw erro;
        await fetchBrands();
        return data;
    };

    return { brands, isLoading, error, fetchBrands, createBrand };
}

/** Cadastra um produto particular no catálogo, dentro de uma marca. */
export async function createMasterProduct(brandId: string, name: string, category?: string, suggestedPrice?: number) {
    const { data, error } = await supabase
        .from("master_products")
        .insert({
            brand_id: brandId,
            name,
            category: category || null,
            suggested_price: suggestedPrice || null,
            is_custom: true,
        })
        .select()
        .single();
    if (error) throw error;
    return data;
}

// ─── Estoque (produto e marca buscados em lote, sem uma consulta por item) ───
export function useInventory() {
    const { user } = useAuth();
    const { toast } = useToast();
    const [inventory, setInventory] = useState<InventoryWithProduct[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchInventory = useCallback(async () => {
        if (!user) return;
        setIsLoading(true);
        try {
            // 1) Itens do estoque
            const { data: invData, error: erroEstoque } = await supabase
                .from("vora_inventory")
                .select("*")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false });
            if (erroEstoque) throw erroEstoque;

            const items = invData ?? [];
            if (items.length === 0) {
                setInventory([]);
                setError(null);
                return;
            }

            // 2) Produtos citados, em uma consulta só
            const productIds = [...new Set(items.map(i => i.master_product_id))];
            const { data: productsData, error: erroProdutos } = await supabase
                .from("master_products")
                .select("*")
                .in("id", productIds);
            if (erroProdutos) throw erroProdutos;
            const productsMap = new Map((productsData ?? []).map(p => [p.id, p]));

            // 3) Marcas citadas, em uma consulta só
            const brandIds = [...new Set((productsData ?? []).map(p => p.brand_id).filter((id): id is string => id !== null))];
            let brandsData: Brand[] = [];
            if (brandIds.length > 0) {
                const { data, error: erroMarcas } = await supabase.from("master_brands").select("*").in("id", brandIds);
                if (erroMarcas) throw erroMarcas;
                brandsData = data ?? [];
            }
            const brandsMap = new Map(brandsData.map(b => [b.id, b]));

            // 4) Junta item, produto e marca
            const enriched: InventoryWithProduct[] = items.map(item => {
                const product = productsMap.get(item.master_product_id);
                const brand = product?.brand_id ? brandsMap.get(product.brand_id) : undefined;
                return {
                    ...item,
                    master_product: product ? { ...product, brand: brand ?? undefined } : undefined,
                };
            });

            setInventory(enriched);
            setError(null);
        } catch (err) {
            setError(traduzErro(err));
        } finally {
            setIsLoading(false);
        }
    }, [user]);

    useEffect(() => { fetchInventory(); }, [fetchInventory]);

    const addToInventory = async (masterProductId: string, quantity: number, costPrice: number, salePrice: number, expirationDate?: string | null) => {
        if (!user) return;
        try {
            // Se o produto já está no estoque, soma a quantidade
            const existing = inventory.find(i => i.master_product_id === masterProductId);
            if (existing) {
                const { error: erro } = await supabase
                    .from("vora_inventory")
                    .update({
                        quantity: existing.quantity + quantity,
                        cost_price: costPrice,
                        sale_price: salePrice,
                        expiration_date: expirationDate || existing.expiration_date,
                        updated_at: new Date().toISOString(),
                    })
                    .eq("id", existing.id);
                if (erro) throw erro;
            } else {
                const { error: erro } = await supabase
                    .from("vora_inventory")
                    .insert({ user_id: user.id, master_product_id: masterProductId, quantity, cost_price: costPrice, sale_price: salePrice, expiration_date: expirationDate || null });
                if (erro) throw erro;
            }
            toast({ title: "Estoque atualizado!" });
            fetchInventory();
        } catch (err) {
            toast({ title: "Não foi possível atualizar o estoque", description: traduzErro(err), variant: "destructive" });
        }
    };

    const updateInventory = async (id: string, data: { quantity?: number; cost_price?: number; sale_price?: number }) => {
        try {
            const { error: erro } = await supabase
                .from("vora_inventory")
                .update({ ...data, updated_at: new Date().toISOString() })
                .eq("id", id);
            if (erro) throw erro;
            toast({ title: "Estoque atualizado!" });
            fetchInventory();
        } catch (err) {
            toast({ title: "Não foi possível atualizar o estoque", description: traduzErro(err), variant: "destructive" });
        }
    };

    const deleteInventoryItem = async (id: string) => {
        try {
            const { error: erro } = await supabase.from("vora_inventory").delete().eq("id", id);
            if (erro) throw erro;
            toast({ title: "Item removido!" });
            fetchInventory();
        } catch (err) {
            toast({ title: "Não foi possível remover o item", description: traduzErro(err), variant: "destructive" });
        }
    };

    return { inventory, isLoading, error, fetchInventory, addToInventory, updateInventory, deleteInventoryItem };
}
