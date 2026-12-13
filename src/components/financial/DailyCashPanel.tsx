import { useState } from "react";
import { ChevronLeft, ChevronRight, Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import { EmptyState } from "@/components/shared/EmptyState";
import { LoadError } from "@/components/shared/LoadError";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { FORMAS_DO_CAIXA, useDailyCash, type FormaDoCaixa } from "@/hooks/useDailyCash";
import { addDays, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { formatBRL, getCategoryLabel, getPaymentLabel, descricaoCurta } from "@/lib/financial-utils";

const NOME_DA_FORMA: Record<FormaDoCaixa, string> = {
    dinheiro: "Dinheiro",
    pix: "Pix",
    debito: "Débito",
    credito: "Crédito",
    outras: "Sem forma informada",
};

/**
 * Caixa de um dia, em dois cards vizinhos da grade: quanto entrou, saiu e ficou (com a forma
 * de pagamento) e a lista do que mexeu. Os dois acompanham o mesmo dia escolhido.
 */
export function DailyCashPanel() {
    const hoje = getTodayStringInBrazil();
    const [dia, setDia] = useState(hoje);
    const { caixa, isLoading, error, refetch } = useDailyCash(dia);
    const ehHoje = dia === hoje;
    const falha = error ? <LoadError what="o caixa do dia" message={error} onRetry={refetch} className="rounded-none border-0" /> : null;

    return (
        <>
            <SectionCard title={ehHoje ? "Caixa de hoje" : `Caixa de ${formatDateBR(dia)}`} data-testid="caixa-do-dia">
                <div className="flex items-center gap-2 px-4 py-3">
                    <Button variant="outline" size="icon" className="shrink-0" aria-label="Dia anterior" onClick={() => setDia(addDays(dia, -1))}>
                        <ChevronLeft />
                    </Button>
                    <Input
                        type="date"
                        aria-label="Dia do caixa"
                        className="min-w-0 flex-1"
                        max={hoje}
                        value={dia}
                        onChange={(e) => e.target.value && e.target.value <= hoje && setDia(e.target.value)}
                    />
                    <Button variant="outline" size="icon" className="shrink-0" aria-label="Dia seguinte" disabled={ehHoje} onClick={() => setDia(addDays(dia, 1))}>
                        <ChevronRight />
                    </Button>
                    {!ehHoje && <Button variant="link" size="sm" className="shrink-0 px-2" onClick={() => setDia(hoje)}>Hoje</Button>}
                </div>

                {falha ?? (isLoading || !caixa ? (
                    <ListSkeleton />
                ) : (
                    <>
                        <ListRow title="Entrou" value={<span data-testid="caixa-entrou">{formatBRL(caixa.entradas)}</span>} />
                        <ListRow title="Saiu" value={<span data-testid="caixa-saiu">{formatBRL(caixa.saidas)}</span>} />
                        <ListRow title="Ficou" value={<span data-testid="caixa-ficou">{formatBRL(caixa.saldo)}</span>} />
                        <div className="px-4 py-3">
                            <h3 className="text-sm font-medium text-muted-foreground">Como entrou</h3>
                            <dl className="mt-1 grid grid-cols-2 gap-x-6 text-sm">
                                {FORMAS_DO_CAIXA.filter((f) => f !== "outras" || caixa.porForma.outras > 0).map((f) => (
                                    <div key={f} className="flex min-h-8 items-center justify-between gap-3" data-testid={`caixa-${f}`}>
                                        <dt>{NOME_DA_FORMA[f]}</dt>
                                        <dd className="font-medium tabular-nums">{formatBRL(caixa.porForma[f])}</dd>
                                    </div>
                                ))}
                            </dl>
                            {caixa.lancamentos.some((l) => l.type === "income" && Number(l.card_fee_percent ?? 0) > 0) && (
                                <p className="mt-1 text-caption text-muted-foreground">Os valores no cartão já estão sem a taxa da maquininha.</p>
                            )}
                        </div>
                    </>
                ))}
            </SectionCard>

            <SectionCard title={ehHoje ? "O que entrou e saiu hoje" : `O que entrou e saiu em ${formatDateBR(dia)}`} data-testid="movimento-do-dia">
                {falha ?? (isLoading || !caixa ? (
                    <ListSkeleton />
                ) : caixa.lancamentos.length === 0 ? (
                    <EmptyState icon={Coins} title={ehHoje ? "Nada entrou nem saiu hoje" : "Nada entrou nem saiu nesse dia"} />
                ) : (
                    caixa.lancamentos.map((l) => {
                        const entrada = l.type === "income";
                        return (
                            <ListRow
                                key={l.id}
                                data-testid="caixa-lancamento"
                                title={getCategoryLabel(l.category)}
                                subtitle={[descricaoCurta(l.description, l.category), l.payment_method ? getPaymentLabel(l.payment_method) : null].filter(Boolean).join(" · ") || undefined}
                                value={`${entrada ? "+" : "-"} ${formatBRL(Number(entrada ? l.net_amount ?? l.amount : l.amount))}`}
                            />
                        );
                    })
                ))}
            </SectionCard>
        </>
    );
}
