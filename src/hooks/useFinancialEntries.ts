import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import { invalidarDinheiro } from "@/lib/queryClient";
import { calculateNetAmount } from "@/lib/financial-utils";
import type { EntryFormData } from "@/lib/schemas/entry";
import type { Database } from "@/integrations/supabase/types";

export type FinancialEntry = Database["public"]["Tables"]["vora_financial_entries"]["Row"];

/**
 * Lançamentos do caixa da conta logada (entradas e gastos, manuais e os que o sistema grava).
 * Um cache só para a tela inteira: anotar, editar ou apagar atualiza tabelas e caixa do dia juntos.
 */
export function useFinancialEntries() {
    const { user } = useAuth();
    const { toast } = useToast();
    const consulta = useQuery({
        queryKey: ["lancamentos", user?.id],
        enabled: !!user,
        queryFn: async (): Promise<FinancialEntry[]> => {
            const { data, error } = await supabase
                .from("vora_financial_entries")
                .select("*")
                .order("entry_date", { ascending: false })
                .order("created_at", { ascending: false });
            if (error) throw error;
            return data;
        },
    });

    /** Grava um lançamento manual novo ou, com id, altera um que já existe. */
    const saveEntry = async (data: EntryFormData, id?: string) => {
        if (!user) return;
        const valores = { ...data, net_amount: calculateNetAmount(data.amount, data.card_fee_percent) };
        const { error } = id
            ? await supabase.from("vora_financial_entries").update({ ...valores, updated_at: new Date().toISOString() }).eq("id", id)
            : await supabase.from("vora_financial_entries").insert({ ...valores, user_id: user.id });
        if (error) {
            toast({ title: id ? "O lançamento não foi atualizado" : "O lançamento não foi registrado", description: traduzErro(error), variant: "destructive" });
            return;
        }
        toast({ title: id ? "Lançamento atualizado" : "Lançamento registrado" });
        invalidarDinheiro();
    };

    const deleteEntry = async (id: string) => {
        const { error } = await supabase.from("vora_financial_entries").delete().eq("id", id);
        if (error) {
            toast({ title: "O lançamento não foi excluído", description: traduzErro(error), variant: "destructive" });
            return;
        }
        toast({ title: "Lançamento excluído" });
        invalidarDinheiro();
    };

    return {
        entries: consulta.data ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: () => { consulta.refetch(); },
        saveEntry,
        deleteEntry,
    };
}
