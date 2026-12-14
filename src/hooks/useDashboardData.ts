import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import { getTodayStringInBrazil } from "@/lib/dateUtils";

/** Números do Início e do resumo da Loja. Todos calculados no banco por vora_dashboard_resumo. */
export interface ResumoDoInicio {
    vendidoHoje: number;
    vendidoNoMes: number;
    aReceber: number;
    atrasado: number;
    /** Vendido menos o custo dos produtos e as taxas do cartão. Não desconta os gastos. */
    lucroDoMes: number;
    lucroHoje: number;
    /** Lucro sobre o vendido, em %. Nulo quando não houve venda no período. */
    margemDoMes: number | null;
    margemHoje: number | null;
    /** Vendas ativas com algum produto sem custo: o lucro delas fica maior do que é. */
    vendasSemCusto: number;
    /** Dinheiro que entrou no mês: vendas à vista, entradas e parcelas recebidas. */
    recebidoNoMes: number;
    gastosDoMes: number;
    estoqueAcabando: number;
    estoqueVencendo: number;
    contasDaSemana: number;
    totalContasDaSemana: number;
    contasVencidas: number;
    /** Conta que ainda não cadastrou nenhuma cliente (nem arquivada). */
    semClientes: boolean;
}

/**
 * Resumo do Início. Duas leituras da mesma função do banco: o mês corrente (padrão dela)
 * e só o dia de hoje, para o "Vendi hoje". Nenhuma conta de dinheiro é feita no navegador.
 */
export function useDashboardData() {
    const { user } = useAuth();
    const consulta = useQuery({
        queryKey: ["inicio", user?.id],
        enabled: !!user,
        queryFn: async (): Promise<ResumoDoInicio> => {
            const hoje = getTodayStringInBrazil();
            const [mes, dia, clientes, semCusto] = await Promise.all([
                supabase.rpc("vora_dashboard_resumo"),
                supabase.rpc("vora_dashboard_resumo", { p_de: hoje, p_ate: hoje }),
                supabase.from("vora_clients").select("id", { count: "exact", head: true }),
                supabase.from("vora_sales_view").select("id", { count: "exact", head: true }).eq("status", "active").gt("items_without_cost", 0),
            ]);
            if (semCusto.error) throw semCusto.error;
            if (mes.error) throw mes.error;
            if (dia.error) throw dia.error;
            if (clientes.error) throw clientes.error;
            const doMes = mes.data[0];
            const doDia = dia.data[0];
            if (!doMes || !doDia) throw new Error("O resumo veio vazio do banco.");
            return {
                vendidoHoje: Number(doDia.vendas_total),
                vendidoNoMes: Number(doMes.vendas_total),
                aReceber: Number(doMes.a_receber),
                atrasado: Number(doMes.atrasado),
                lucroDoMes: Number(doMes.lucro),
                lucroHoje: Number(doDia.lucro),
                margemDoMes: doMes.margem_percent == null ? null : Number(doMes.margem_percent),
                margemHoje: doDia.margem_percent == null ? null : Number(doDia.margem_percent),
                vendasSemCusto: semCusto.count ?? 0,
                recebidoNoMes: Number(doMes.recebido),
                gastosDoMes: Number(doMes.despesas),
                estoqueAcabando: Number(doMes.estoque_baixo_qtd),
                estoqueVencendo: Number(doMes.estoque_vencendo_qtd),
                contasDaSemana: Number(doMes.contas_pessoais_semana_qtd),
                totalContasDaSemana: Number(doMes.contas_pessoais_semana_total),
                contasVencidas: Number(doMes.contas_pessoais_vencidas_qtd),
                semClientes: (clientes.count ?? 0) === 0,
            };
        },
    });

    return {
        resumo: consulta.data ?? null,
        isLoading: consulta.isLoading,
        error: consulta.error ? traduzErro(consulta.error) : null,
        refetch: consulta.refetch,
    };
}
