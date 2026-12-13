import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import type { CreateSalePayload } from "@/lib/schemas/sale";
import type { Database } from "@/integrations/supabase/types";

type Sale = Database["public"]["Tables"]["vora_sales"]["Row"];
type SaleItem = Database["public"]["Tables"]["vora_sale_items"]["Row"];
type Client = Database["public"]["Tables"]["vora_clients"]["Row"];

export interface SaleWithDetails extends Sale {
    client?: Client | null;
    items?: SaleItem[];
}

export function useSales() {
    const { user } = useAuth();
    const { toast } = useToast();
    const [sales, setSales] = useState<SaleWithDetails[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchSales = useCallback(async () => {
        if (!user) return;
        setIsLoading(true);
        try {
            // 1) Fetch sales with client data in one query
            const { data: salesData, error } = await supabase
                .from("vora_sales")
                .select("*, client:vora_clients(*)")
                .eq("user_id", user.id)
                .order("sale_date", { ascending: false });
            if (error) throw error;

            const allSales = salesData ?? [];
            if (allSales.length === 0) {
                setSales([]);
                setError(null);
                return;
            }

            // 2) Batch-fetch all items for all sales in one query
            const saleIds = allSales.map(s => s.id);
            const { data: allItems, error: erroItens } = await supabase
                .from("vora_sale_items")
                .select("*")
                .in("sale_id", saleIds);
            if (erroItens) throw erroItens;

            const itemsBySale = new Map<string, SaleItem[]>();
            (allItems ?? []).forEach(item => {
                const list = itemsBySale.get(item.sale_id!) ?? [];
                list.push(item);
                itemsBySale.set(item.sale_id!, list);
            });

            // 3) Assemble
            const salesWithDetails: SaleWithDetails[] = allSales.map((sale: any) => ({
                ...sale,
                client: sale.client ?? null,
                items: itemsBySale.get(sale.id) ?? [],
            }));

            setSales(salesWithDetails);
            setError(null);
        } catch (err) {
            setError(traduzErro(err));
        } finally {
            setIsLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchSales();
    }, [fetchSales]);

    const createSale = async (payload: CreateSalePayload): Promise<string | null> => {
        if (!user) return null;
        try {
            const { data, error } = await supabase.rpc("create_sale_with_receivables", {
                p_user_id: user.id,
                p_client_id: payload.client_id,
                p_sale_date: payload.sale_date,
                p_payment_method: payload.payment_method,
                p_discount: payload.discount,
                p_total_amount: payload.total_amount,
                p_installments: payload.installments,
                p_first_installment_date: payload.first_installment_date || "",
                p_items: payload.items,
                p_receivables: payload.receivables,
            });
            if (error) throw error;
            toast({ title: "Venda registrada com sucesso!" });
            fetchSales();
            return data;
        } catch (err) {
            toast({ title: "A venda não foi registrada", description: traduzErro(err), variant: "destructive" });
            return null;
        }
    };

    const deleteSale = async (id: string) => {
        if (!user) return;
        try {
            // Usa RPC atômica — tudo roda em uma transação no banco
            const { error } = await supabase.rpc("delete_sale_atomic", {
                p_sale_id: id,
                p_user_id: user.id,
            });
            if (error) throw error;

            toast({ title: "Venda excluída e estoque revertido!" });
            fetchSales();
        } catch (err) {
            toast({ title: "A venda não foi excluída", description: traduzErro(err), variant: "destructive" });
        }
    };

    return { sales, isLoading, error, fetchSales, createSale, deleteSale };
}
