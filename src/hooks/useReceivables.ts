import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import { getTodayStringInBrazil } from "@/lib/dateUtils";
import type { Database } from "@/integrations/supabase/types";

type Receivable = Database["public"]["Tables"]["vora_receivables"]["Row"];
type InsertReceivable = Database["public"]["Tables"]["vora_receivables"]["Insert"];
type UpdateReceivable = Database["public"]["Tables"]["vora_receivables"]["Update"];

export function useReceivables() {
    const { user } = useAuth();
    const { toast } = useToast();
    const [receivables, setReceivables] = useState<Receivable[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchReceivables = useCallback(async () => {
        if (!user) return;
        setIsLoading(true);
        try {
            const { data, error } = await supabase
                .from("vora_receivables")
                .select("*")
                .eq("user_id", user.id)
                .order("due_date", { ascending: true });
            if (error) throw error;

            // Auto-update overdue status and persist to DB
            const today = getTodayStringInBrazil();
            const overdueIds: string[] = [];
            const updated = (data ?? []).map((r) => {
                if (r.status === "pending" && r.due_date < today) {
                    overdueIds.push(r.id);
                    return { ...r, status: "overdue" };
                }
                return r;
            });

            // Persist overdue status in one batch update
            if (overdueIds.length > 0) {
                await supabase
                    .from("vora_receivables")
                    .update({ status: "overdue" } as any)
                    .in("id", overdueIds);
            }

            setReceivables(updated);
            setError(null);
        } catch (err) {
            setError(traduzErro(err));
        } finally {
            setIsLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchReceivables();
    }, [fetchReceivables]);

    const createReceivable = async (data: Omit<InsertReceivable, "user_id">) => {
        if (!user) return;
        try {
            const { error } = await supabase.from("vora_receivables").insert({
                ...data,
                user_id: user.id,
            });
            if (error) throw error;
            toast({ title: "Recebível registrado!" });
            fetchReceivables();
        } catch (err) {
            toast({ title: "O fiado não foi registrado", description: traduzErro(err), variant: "destructive" });
        }
    };

    const updateReceivable = async (id: string, data: UpdateReceivable) => {
        try {
            const { error } = await supabase
                .from("vora_receivables")
                .update({ ...data, updated_at: new Date().toISOString() })
                .eq("id", id);
            if (error) throw error;
            toast({ title: "Recebível atualizado!" });
            fetchReceivables();
        } catch (err) {
            toast({ title: "O fiado não foi atualizado", description: traduzErro(err), variant: "destructive" });
        }
    };

    const deleteReceivable = async (id: string) => {
        try {
            const { error } = await supabase
                .from("vora_receivables")
                .delete()
                .eq("id", id);
            if (error) throw error;
            toast({ title: "Recebível excluído!" });
            fetchReceivables();
        } catch (err) {
            toast({ title: "O fiado não foi excluído", description: traduzErro(err), variant: "destructive" });
        }
    };

    const markAsPaid = async (id: string, paymentDate?: string) => {
        const date = paymentDate || getTodayStringInBrazil();
        const receivable = receivables.find(r => r.id === id);
        if (!receivable) return;
        try {
            const { error } = await supabase
                .from("vora_receivables")
                .update({
                    status: "paid",
                    amount_paid: receivable.amount_due,
                    payment_date: date,
                    updated_at: new Date().toISOString(),
                } as any)
                .eq("id", id);
            if (error) throw error;
            toast({ title: "Pagamento confirmado!" });
            fetchReceivables();
        } catch (err) {
            toast({ title: "O pagamento não foi confirmado", description: traduzErro(err), variant: "destructive" });
        }
    };

    return { receivables, isLoading, error, fetchReceivables, createReceivable, updateReceivable, deleteReceivable, markAsPaid };
}
