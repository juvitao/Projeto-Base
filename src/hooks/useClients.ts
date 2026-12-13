import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import type { Database } from "@/integrations/supabase/types";

export type Client = Database["public"]["Tables"]["vora_clients"]["Row"];

/** Dados que a tela envia. O dono não vai aqui: o banco grava auth.uid() sozinho. */
export interface NovaCliente {
    name: string;
    phone: string;
    email?: string;
    address?: string;
}

// A chave leva o id da conta: cache de uma conta nunca responde por outra.
const chaveClientes = (userId: string | undefined) => ["clientes", userId] as const;

/** Lista das clientes ativas da conta logada. */
export function useClients() {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: chaveClientes(user?.id),
        enabled: !!user,
        queryFn: async (): Promise<Client[]> => {
            const { data, error } = await supabase
                .from("vora_clients")
                .select("*")
                .eq("status", "active")
                .order("name", { ascending: true });
            if (error) throw error;
            return data;
        },
    });

    return {
        clients: consulta.data ?? [],
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: consulta.refetch,
    };
}

/** Único caminho de cadastro de cliente: tela de clientes, cadastro rápido da venda e importação. */
export function useCreateClients() {
    const { user } = useAuth();
    const cache = useQueryClient();

    const mutacao = useMutation({
        mutationFn: async (novas: NovaCliente[]): Promise<Client[]> => {
            const { data, error } = await supabase.from("vora_clients").insert(novas).select();
            if (error) throw error;
            return data;
        },
        onSuccess: () => cache.invalidateQueries({ queryKey: chaveClientes(user?.id) }),
    });

    return { createClients: mutacao.mutateAsync, isCreating: mutacao.isPending };
}
