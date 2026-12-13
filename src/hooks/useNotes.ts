import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import { queryClient } from "@/lib/queryClient";
import type { NoteFormData } from "@/lib/schemas/note";
import type { Database } from "@/integrations/supabase/types";

export type Anotacao = Database["public"]["Tables"]["vora_personal_notes"]["Row"];

/** Anotações e afazeres da conta logada. O banco só devolve as da própria conta (RLS). */
export function useNotes() {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["anotacoes", user?.id],
        enabled: !!user,
        queryFn: async (): Promise<Anotacao[]> => {
            const { data, error } = await supabase
                .from("vora_personal_notes")
                .select("*")
                .order("created_at", { ascending: false });
            if (error) throw error;
            return data;
        },
    });
    return {
        notes: consulta.data ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: () => { consulta.refetch(); },
    };
}

/** Escritas das anotações. Cada uma lança o erro do banco para a tela mostrar. */
export function useNoteActions() {
    const recarregar = () => queryClient.invalidateQueries({ queryKey: ["anotacoes"] });

    /** Guarda uma anotação nova ou, com id, altera uma que já existe. */
    const saveNote = async (dados: NoteFormData, id?: string) => {
        // Data só faz sentido em afazer; nota solta nunca leva prazo
        const valores = { ...dados, due_on: dados.kind === "afazer" ? dados.due_on : null };
        const { error } = id
            ? await supabase.from("vora_personal_notes").update(valores).eq("id", id)
            : await supabase.from("vora_personal_notes").insert(valores);
        if (error) throw error;
        await recarregar();
    };

    /** Marca o afazer como feito (grava a hora) ou desfaz (limpa o campo). */
    const toggleDone = async (id: string, feito: boolean) => {
        const { error } = await supabase
            .from("vora_personal_notes")
            .update({ done_at: feito ? new Date().toISOString() : null })
            .eq("id", id);
        if (error) throw error;
        await recarregar();
    };

    const deleteNote = async (id: string) => {
        const { error } = await supabase.from("vora_personal_notes").delete().eq("id", id);
        if (error) throw error;
        await recarregar();
    };

    return { saveNote, toggleDone, deleteNote };
}
