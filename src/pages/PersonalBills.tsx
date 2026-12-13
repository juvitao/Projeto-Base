import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Loader2, Plus } from "lucide-react";
import { LoadError } from "@/components/shared/LoadError";
import { BillsList } from "@/components/personal/BillsList";
import { BillFormDialog } from "@/components/personal/BillFormDialog";
import { BillDetailDialog } from "@/components/personal/BillDetailDialog";
import { avisoDaSemana, situacaoDaConta, usePersonalBills, type ContaPessoal } from "@/hooks/usePersonalBills";
import { formatBRL } from "@/lib/financial-utils";
import { getTodayStringInBrazil, nomeDoMes, somarMeses } from "@/lib/dateUtils";

type Janela = { tipo: "detalhe" | "editar"; conta: ContaPessoal } | { tipo: "nova" } | null;

const PersonalBills = () => {
    const { bills, isLoading, error, refetch } = usePersonalBills();
    const hoje = getTodayStringInBrazil();
    const mesDeHoje = hoje.slice(0, 7);
    const [mes, setMes] = useState(mesDeHoje);
    const [verPagas, setVerPagas] = useState(false);
    const [janela, setJanela] = useState<Janela>(null);

    const aviso = useMemo(() => avisoDaSemana(bills), [bills]);

    const grupos = useMemo(() => {
        const doMes = bills.filter((c) => c.due_date.slice(0, 7) === mes);
        const abertasDoMes = doMes.filter((c) => !c.paid_at);
        const pagas = doMes.filter((c) => c.paid_at);
        // No mês corrente entram também o que ficou para trás e o que vence na semana, mesmo virando o mês:
        // é o que ela tem de pagar agora.
        const abertas = mes === mesDeHoje
            ? bills.filter((c) => !c.paid_at && (c.due_date.slice(0, 7) === mes || situacaoDaConta(c, hoje) !== "depois"))
            : abertasDoMes;
        return {
            atrasadas: abertas.filter((c) => situacaoDaConta(c, hoje) === "atrasada"),
            estaSemana: abertas.filter((c) => situacaoDaConta(c, hoje) === "esta_semana"),
            depois: abertas.filter((c) => situacaoDaConta(c, hoje) === "depois"),
            pagas,
            faltaPagar: abertasDoMes.reduce((s, c) => s + c.amount, 0),
            jaPagou: pagas.reduce((s, c) => s + c.amount, 0),
            atrasadoDeAntes: mes === mesDeHoje
                ? abertas.filter((c) => c.due_date.slice(0, 7) < mes).reduce((s, c) => s + c.amount, 0)
                : 0,
            temAberta: abertas.length > 0,
        };
    }, [bills, mes, mesDeHoje, hoje]);

    const noMesCorrente = mes === mesDeHoje;
    const vazio = !grupos.temAberta && grupos.pagas.length === 0;

    return (
        <div className="mx-auto max-w-2xl space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-title">Minhas contas</h1>
                    <p className="text-sm text-muted-foreground">Pessoal. Não entra no dinheiro da loja.</p>
                </div>
                <Button onClick={() => setJanela({ tipo: "nova" })} className="gap-1.5 active:scale-95 transition-transform">
                    <Plus className="h-4 w-4" /> Nova conta
                </Button>
            </div>

            {isLoading ? (
                <div className="flex h-32 items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
            ) : error ? (
                <LoadError what="as suas contas" message={error} onRetry={refetch} />
            ) : (
                <>
                    {(aviso.atrasadas > 0 || aviso.daSemana > 0) && (
                        <div
                            role="status"
                            data-testid="aviso-da-semana"
                            className={`rounded-xl border p-4 text-sm ${aviso.atrasadas > 0 ? "border-destructive/30 bg-destructive-soft" : "bg-muted/40"}`}
                        >
                            {aviso.atrasadas > 0 && (
                                <p className="font-medium text-destructive-text">
                                    {aviso.atrasadas === 1 ? "1 conta atrasada" : `${aviso.atrasadas} contas atrasadas`}, {formatBRL(aviso.totalAtrasado)}
                                </p>
                            )}
                            {aviso.daSemana > 0 && (
                                <p className="font-medium">
                                    {aviso.daSemana === 1 ? "1 conta vence" : `${aviso.daSemana} contas vencem`} nos próximos 7 dias, {formatBRL(aviso.totalDaSemana)}
                                </p>
                            )}
                        </div>
                    )}

                    <div className="flex items-center justify-center gap-1" role="group" aria-label="Escolher o mês">
                        <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => setMes(somarMeses(mes, -1))} className="h-11 w-11 active:scale-90 transition-transform">
                            <ChevronLeft className="h-5 w-5" />
                        </Button>
                        <p className="min-w-40 text-center font-semibold" aria-live="polite" data-testid="mes-escolhido">{nomeDoMes(mes)}</p>
                        <Button variant="ghost" size="icon" aria-label="Mês seguinte" onClick={() => setMes(somarMeses(mes, 1))} className="h-11 w-11 active:scale-90 transition-transform">
                            <ChevronRight className="h-5 w-5" />
                        </Button>
                    </div>

                    <div className="space-y-1">
                        <p className="text-sm font-medium text-muted-foreground">{noMesCorrente ? "Falta pagar este mês" : `Falta pagar em ${nomeDoMes(mes)}`}</p>
                        <p className="text-hero tabular-nums lg:text-hero-lg" data-testid="falta-pagar">{formatBRL(grupos.faltaPagar)}</p>
                        <p className="mt-1 text-sm text-muted-foreground" data-testid="ja-pagou">Você já pagou {formatBRL(grupos.jaPagou)}</p>
                        {grupos.atrasadoDeAntes > 0 && (
                            <p className="mt-1 text-sm text-destructive-text">Mais {formatBRL(grupos.atrasadoDeAntes)} atrasado de meses anteriores</p>
                        )}
                    </div>

                    {vazio ? (
                        <div className="space-y-3 rounded-2xl border p-8 text-center border-border bg-card">
                            <div>
                                <p className="font-semibold">{noMesCorrente ? "Nenhuma conta este mês" : `Nenhuma conta em ${nomeDoMes(mes)}`}</p>
                                <p className="text-sm text-muted-foreground">Anote boleto, luz e cartão para ver o que vence.</p>
                            </div>
                            <Button variant="outline" onClick={() => setJanela({ tipo: "nova" })} className="gap-1.5 active:scale-95 transition-transform">
                                <Plus className="h-4 w-4" /> Nova conta
                            </Button>
                        </div>
                    ) : (
                        <>
                            {!grupos.temAberta && (
                                <p className="rounded-2xl border p-6 text-center text-sm text-muted-foreground border-border bg-card">Tudo pago neste mês.</p>
                            )}
                            <BillsList id="contas-atrasadas" title="Atrasadas" bills={grupos.atrasadas} onOpen={(conta) => setJanela({ tipo: "detalhe", conta })} />
                            <BillsList id="contas-da-semana" title="Esta semana" bills={grupos.estaSemana} onOpen={(conta) => setJanela({ tipo: "detalhe", conta })} />
                            <BillsList id="contas-depois" title={noMesCorrente ? "Resto do mês" : "Contas do mês"} bills={grupos.depois} onOpen={(conta) => setJanela({ tipo: "detalhe", conta })} />

                            {grupos.pagas.length > 0 && (
                                <div className="space-y-3">
                                    <Button variant="ghost" size="sm" aria-expanded={verPagas} onClick={() => setVerPagas(!verPagas)} className="active:scale-95 transition-transform">
                                        {verPagas ? "Esconder contas pagas" : `Ver contas pagas (${grupos.pagas.length})`}
                                    </Button>
                                    {verPagas && (
                                        <BillsList id="contas-pagas" title="Pagas" bills={grupos.pagas} onOpen={(conta) => setJanela({ tipo: "detalhe", conta })} />
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </>
            )}

            {janela?.tipo === "nova" && <BillFormDialog onClose={() => setJanela(null)} />}
            {janela?.tipo === "editar" && <BillFormDialog bill={janela.conta} onClose={() => setJanela(null)} />}
            {janela?.tipo === "detalhe" && (
                <BillDetailDialog
                    bill={janela.conta}
                    onClose={() => setJanela(null)}
                    onEdit={() => setJanela({ tipo: "editar", conta: janela.conta })}
                />
            )}
        </div>
    );
};

export default PersonalBills;
