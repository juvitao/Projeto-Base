import { Link } from "react-router-dom";
import { AlertCircle, ChevronRight, Wallet } from "lucide-react";
import { avisoDaSemana, usePersonalBills } from "@/hooks/usePersonalBills";
import { formatBRL } from "@/lib/financial-utils";

/**
 * Única linha de dinheiro pessoal fora de Minhas contas: o que vence na semana e o que atrasou.
 * Fica depois de um divisor, separada dos números da loja, e leva para a tela das contas.
 */
export function PersonalBillsLine() {
    const { bills, isLoading, error } = usePersonalBills();
    if (isLoading) return null;

    const aviso = avisoDaSemana(bills);
    const quantidade = aviso.atrasadas + aviso.daSemana;
    const total = aviso.totalAtrasado + aviso.totalDaSemana;

    let resumo = "Nenhuma conta esta semana";
    if (error) resumo = "Não foi possível carregar as suas contas";
    else if (aviso.daSemana > 0) resumo = aviso.daSemana === 1 ? "1 vence esta semana" : `${aviso.daSemana} vencem esta semana`;
    else if (aviso.atrasadas > 0) resumo = aviso.atrasadas === 1 ? "1 conta atrasada" : `${aviso.atrasadas} contas atrasadas`;

    return (
        <section className="space-y-2 border-t pt-6" aria-labelledby="inicio-pessoal">
            <h2 id="inicio-pessoal" className="text-xs font-medium text-muted-foreground">Pessoal</h2>
            <Link
                to="/personal"
                data-testid="linha-contas-pessoais"
                className="flex items-center gap-3 rounded-xl border p-4 hover:bg-muted/50 active:bg-muted"
            >
                <Wallet className="h-5 w-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">Minhas contas</p>
                    <p className="truncate text-xs text-muted-foreground">{resumo}</p>
                </div>
                {!error && aviso.atrasadas > 0 && (
                    <span className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-destructive/10 px-2.5 text-xs font-medium text-destructive">
                        <AlertCircle className="h-3.5 w-3.5" /> Atrasado
                    </span>
                )}
                {!error && quantidade > 0 && <p className="shrink-0 text-sm font-bold tabular-nums">{formatBRL(total)}</p>}
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>
        </section>
    );
}
