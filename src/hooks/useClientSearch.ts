import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { traduzErro } from "@/lib/errors";
import type { Database } from "@/integrations/supabase/types";

type Client = Database["public"]["Tables"]["vora_clients"]["Row"];

/**
 * Sanitiza input de busca removendo caracteres que podem manipular filtros PostgREST.
 */
function sanitizeSearchInput(input: string): string {
    return input.replace(/[%_(),."'\\]/g, '');
}

export function useClientSearch() {
    const [clients, setClients] = useState<Client[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    // Busca que falhou não pode parecer "nenhum cliente": a tela mostra este aviso.
    const [error, setError] = useState<string | null>(null);

    const searchClients = useCallback(async (query: string) => {
        const sanitized = sanitizeSearchInput(query);
        if (!sanitized || sanitized.length < 2) {
            setClients([]);
            setError(null);
            return;
        }
        setIsSearching(true);
        try {
            // Só clientes ativas (arquivada não entra em venda nova). Nome e telefone em filtros separados (mais seguro que .or() com interpolação)
            const [nameRes, phoneRes] = await Promise.all([
                supabase
                    .from("vora_clients")
                    .select("*")
                    .is("archived_at", null)
                    .ilike("name", `%${sanitized}%`)
                    .limit(10),
                supabase
                    .from("vora_clients")
                    .select("*")
                    .is("archived_at", null)
                    .ilike("phone", `%${sanitized}%`)
                    .limit(10),
            ]);
            if (nameRes.error) throw nameRes.error;
            if (phoneRes.error) throw phoneRes.error;

            const merged = new Map<string, Client>();
            [...(nameRes.data ?? []), ...(phoneRes.data ?? [])].forEach(c => merged.set(c.id, c));
            setClients([...merged.values()].slice(0, 10));
            setError(null);
        } catch (err) {
            setClients([]);
            setError(traduzErro(err));
        } finally {
            setIsSearching(false);
        }
    }, []);

    return { clients, isSearching, error, searchClients };
}
