import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import type { FinancialEntry } from "@/hooks/useFinancialEntries";

export const FORMAS_DO_CAIXA = ["dinheiro", "pix", "debito", "credito", "outras"] as const;
export type FormaDoCaixa = (typeof FORMAS_DO_CAIXA)[number];

export interface CaixaDoDia {
    /** O que entrou, já sem a taxa do cartão (o mesmo número da vora_cash_daily). */
    entradas: number;
    saidas: number;
    saldo: number;
    /** Entradas do dia separadas por forma de pagamento, também líquidas de taxa. */
    porForma: Record<FormaDoCaixa, number>;
    lancamentos: FinancialEntry[];
}

/** Junta as variações de crédito (à vista, 2x, 3x...) numa forma só. */
function formaDoCaixa(metodo: string | null): FormaDoCaixa {
    if (metodo === "dinheiro" || metodo === "pix" || metodo === "debito") return metodo;
    if (metodo?.startsWith("credito")) return "credito";
    return "outras";
}

/**
 * Caixa de um dia: os totais vêm da view vora_cash_daily (conta feita no banco) e a
 * divisão por forma de pagamento sai dos lançamentos do mesmo dia, agrupados aqui.
 */
export function useDailyCash(day: string) {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["caixa-do-dia", user?.id, day],
        enabled: !!user,
        queryFn: async (): Promise<CaixaDoDia> => {
            const [totais, lancamentos] = await Promise.all([
                supabase.from("vora_cash_daily").select("entradas, saidas, saldo").eq("entry_date", day).maybeSingle(),
                supabase.from("vora_financial_entries").select("*").eq("entry_date", day).order("created_at", { ascending: false }),
            ]);
            if (totais.error) throw totais.error;
            if (lancamentos.error) throw lancamentos.error;

            const porForma: Record<FormaDoCaixa, number> = { dinheiro: 0, pix: 0, debito: 0, credito: 0, outras: 0 };
            for (const l of lancamentos.data) {
                if (l.type === "income") porForma[formaDoCaixa(l.payment_method)] += Number(l.net_amount ?? l.amount);
            }
            return {
                // Dia sem lançamento não tem linha na view: aí zero é a resposta certa do banco
                entradas: Number(totais.data?.entradas ?? 0),
                saidas: Number(totais.data?.saidas ?? 0),
                saldo: Number(totais.data?.saldo ?? 0),
                porForma,
                lancamentos: lancamentos.data,
            };
        },
    });
    return {
        caixa: consulta.data,
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: () => { consulta.refetch(); },
    };
}
