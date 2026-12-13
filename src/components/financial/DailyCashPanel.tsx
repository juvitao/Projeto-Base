import { useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadError } from "@/components/shared/LoadError";
import { FORMAS_DO_CAIXA, useDailyCash, type FormaDoCaixa } from "@/hooks/useDailyCash";
import { addDays, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { formatBRL, getCategoryLabel, getPaymentLabel } from "@/lib/financial-utils";

const NOME_DA_FORMA: Record<FormaDoCaixa, string> = {
    dinheiro: "Dinheiro",
    pix: "Pix",
    debito: "Débito",
    credito: "Crédito",
    outras: "Sem forma informada",
};

/** Caixa de um dia: quanto entrou por forma de pagamento, quanto saiu, quanto ficou e a lista do que mexeu. */
export function DailyCashPanel() {
    const hoje = getTodayStringInBrazil();
    const [dia, setDia] = useState(hoje);
    const { caixa, isLoading, error, refetch } = useDailyCash(dia);
    const ehHoje = dia === hoje;

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{ehHoje ? "Caixa de hoje" : `Caixa de ${formatDateBR(dia)}`}</h2>
                <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="icon" aria-label="Dia anterior" onClick={() => setDia(addDays(dia, -1))} className="active:scale-95 transition-transform">
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Input
                        type="date"
                        aria-label="Dia do caixa"
                        className="w-40"
                        max={hoje}
                        value={dia}
                        onChange={(e) => e.target.value && e.target.value <= hoje && setDia(e.target.value)}
                    />
                    <Button variant="outline" size="icon" aria-label="Dia seguinte" disabled={ehHoje} onClick={() => setDia(addDays(dia, 1))} className="active:scale-95 transition-transform">
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                    {!ehHoje && (
                        <Button variant="ghost" size="sm" onClick={() => setDia(hoje)} className="active:scale-95 transition-transform">Hoje</Button>
                    )}
                </div>
            </div>

            {error ? (
                <LoadError what="o caixa do dia" message={error} onRetry={refetch} />
            ) : isLoading || !caixa ? (
                <div className="flex items-center justify-center h-32">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
            ) : (
                <>
                    <dl className="grid grid-cols-3 gap-3">
                        {([
                            ["Entrou", caixa.entradas, "caixa-entrou", ""],
                            ["Saiu", caixa.saidas, "caixa-saiu", ""],
                            ["Ficou", caixa.saldo, "caixa-ficou", caixa.saldo < 0 ? "text-destructive" : ""],
                        ] as const).map(([rotulo, valor, testId, cor]) => (
                            <div key={rotulo} className="rounded-xl border p-3 sm:p-4">
                                <dt className="text-sm text-muted-foreground">{rotulo}</dt>
                                <dd className={`text-lg sm:text-2xl font-semibold tabular-nums tracking-tight ${cor}`} data-testid={testId}>{formatBRL(valor)}</dd>
                            </div>
                        ))}
                    </dl>

                    <section className="space-y-2" aria-labelledby="caixa-por-forma">
                        <h3 id="caixa-por-forma" className="text-sm font-semibold">Como entrou</h3>
                        <dl className="rounded-xl border divide-y text-sm">
                            {FORMAS_DO_CAIXA.filter((f) => f !== "outras" || caixa.porForma.outras > 0).map((f) => (
                                <div key={f} className="flex items-center justify-between gap-3 p-3" data-testid={`caixa-${f}`}>
                                    <dt className="text-muted-foreground">{NOME_DA_FORMA[f]}</dt>
                                    <dd className="font-medium tabular-nums">{formatBRL(caixa.porForma[f])}</dd>
                                </div>
                            ))}
                        </dl>
                        {caixa.lancamentos.some((l) => l.type === "income" && Number(l.card_fee_percent ?? 0) > 0) && (
                            <p className="text-xs text-muted-foreground">Os valores no cartão já estão sem a taxa da maquininha.</p>
                        )}
                    </section>

                    <section className="space-y-2" aria-labelledby="caixa-movimento">
                        <h3 id="caixa-movimento" className="text-sm font-semibold">O que entrou e saiu</h3>
                        {caixa.lancamentos.length === 0 ? (
                            <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
                                {ehHoje ? "Nada entrou nem saiu hoje." : "Nada entrou nem saiu nesse dia."}
                            </p>
                        ) : (
                            <ul className="rounded-xl border divide-y">
                                {caixa.lancamentos.map((l) => {
                                    const entrada = l.type === "income";
                                    return (
                                        <li key={l.id} className="flex items-start justify-between gap-3 p-3" data-testid="caixa-lancamento">
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium">{getCategoryLabel(l.category)}</p>
                                                <p className="text-xs text-muted-foreground break-words">
                                                    {[l.description, l.payment_method ? getPaymentLabel(l.payment_method) : null].filter(Boolean).join(", ")}
                                                </p>
                                            </div>
                                            <span className={`shrink-0 text-sm font-semibold tabular-nums ${entrada ? "text-emerald-600" : "text-destructive"}`}>
                                                {entrada ? "+" : "-"} {formatBRL(Number(entrada ? l.net_amount ?? l.amount : l.amount))}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>
                </>
            )}
        </div>
    );
}
