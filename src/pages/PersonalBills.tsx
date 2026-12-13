import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { AlertCircle, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Plus, Receipt } from "lucide-react";
import { Page, PageGrid } from "@/components/shared/Page";
import { HeroNumber } from "@/components/shared/HeroNumber";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterPills } from "@/components/shared/FilterPills";
import { LoadError } from "@/components/shared/LoadError";
import { BillsList } from "@/components/personal/BillsList";
import { BillFormSheet } from "@/components/personal/BillFormSheet";
import { BillDetailSheet } from "@/components/personal/BillDetailSheet";
import { avisoDaSemana, situacaoDaConta, usePersonalBills, type ContaPessoal } from "@/hooks/usePersonalBills";
import { formatBRL } from "@/lib/financial-utils";
import { getTodayStringInBrazil, nomeDoMes, somarMeses } from "@/lib/dateUtils";

type Janela = { tipo: "detalhe" | "editar"; conta: ContaPessoal } | { tipo: "nova" } | null;
type Lista = "abertas" | "pagas";

const CLASSE_DA_SETA = "grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const PersonalBills = () => {
    const { bills, isLoading, error, refetch } = usePersonalBills();
    const hoje = getTodayStringInBrazil();
    const mesDeHoje = hoje.slice(0, 7);
    const [mes, setMes] = useState(mesDeHoje);
    const [lista, setLista] = useState<Lista>("abertas");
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
    // Sem conta paga no mês não há o que escolher: vale a lista do que falta pagar
    const listaVista: Lista = grupos.pagas.length > 0 ? lista : "abertas";
    const abrir = (conta: ContaPessoal) => setJanela({ tipo: "detalhe", conta });
    const trocarMes = (passo: number) => { setMes(somarMeses(mes, passo)); setLista("abertas"); };

    return (
        <Page
            title="Minhas contas"
            subtitle="Pessoal. Não entra no dinheiro da loja."
            action={<Button onClick={() => setJanela({ tipo: "nova" })}><Plus /> Nova conta</Button>}
        >
            {error ? (
                <LoadError what="as suas contas" message={error} onRetry={refetch} />
            ) : (
                <PageGrid>
                    <HeroNumber
                        label={noMesCorrente ? "Falta pagar este mês" : `Falta pagar em ${nomeDoMes(mes)}`}
                        value={grupos.faltaPagar}
                        support={`Você já pagou ${formatBRL(grupos.jaPagou)}${grupos.atrasadoDeAntes > 0 ? `. Mais ${formatBRL(grupos.atrasadoDeAntes)} atrasado de meses anteriores.` : ""}`}
                        data-testid="falta-pagar"
                    >
                        <div className="flex min-h-14 items-center justify-between gap-2 px-2" role="group" aria-label="Escolher o mês">
                            <button type="button" aria-label="Mês anterior" onClick={() => trocarMes(-1)} className={CLASSE_DA_SETA}>
                                <ChevronLeft className="size-5" aria-hidden />
                            </button>
                            <p className="text-base font-medium" aria-live="polite" data-testid="mes-escolhido">{nomeDoMes(mes)}</p>
                            <button type="button" aria-label="Mês seguinte" onClick={() => trocarMes(1)} className={CLASSE_DA_SETA}>
                                <ChevronRight className="size-5" aria-hidden />
                            </button>
                        </div>
                        {aviso.atrasadas > 0 && (
                            <ListRow
                                data-testid="aviso-atrasadas"
                                leading={<AlertCircle className="text-destructive-text" aria-hidden />}
                                title={aviso.atrasadas === 1 ? "1 conta atrasada" : `${aviso.atrasadas} contas atrasadas`}
                                subtitle="Pague primeiro"
                                value={formatBRL(aviso.totalAtrasado)}
                            />
                        )}
                        {aviso.daSemana > 0 && (
                            <ListRow
                                data-testid="aviso-da-semana"
                                leading={<CalendarClock aria-hidden />}
                                title={aviso.daSemana === 1 ? "1 conta vence" : `${aviso.daSemana} contas vencem`}
                                subtitle="Nos próximos 7 dias"
                                value={formatBRL(aviso.totalDaSemana)}
                            />
                        )}
                    </HeroNumber>

                    <SectionCard
                        title={noMesCorrente ? "Contas do mês" : `Contas de ${nomeDoMes(mes)}`}
                        headerAction={grupos.pagas.length > 0 && (
                            <FilterPills<Lista>
                                label="Escolher a lista"
                                options={[{ id: "abertas", label: "A pagar" }, { id: "pagas", label: `Pagas (${grupos.pagas.length})` }]}
                                value={listaVista}
                                onChange={setLista}
                            />
                        )}
                    >
                        {isLoading ? (
                            <ListSkeleton />
                        ) : vazio ? (
                            <EmptyState
                                icon={Receipt}
                                title={noMesCorrente ? "Nenhuma conta este mês" : `Nenhuma conta em ${nomeDoMes(mes)}`}
                                text="Anote boleto, luz e cartão para ver o que vence."
                            />
                        ) : listaVista === "pagas" ? (
                            <BillsList id="contas-pagas" title="Pagas" bills={grupos.pagas} onOpen={abrir} />
                        ) : !grupos.temAberta ? (
                            <EmptyState icon={CheckCircle2} title="Tudo pago neste mês" text="Nenhuma conta esperando pagamento." />
                        ) : (
                            <>
                                <BillsList id="contas-atrasadas" title="Atrasadas" bills={grupos.atrasadas} onOpen={abrir} />
                                <BillsList id="contas-da-semana" title="Esta semana" bills={grupos.estaSemana} onOpen={abrir} />
                                <BillsList id="contas-depois" title={noMesCorrente ? "Resto do mês" : "A pagar"} bills={grupos.depois} onOpen={abrir} />
                            </>
                        )}
                    </SectionCard>
                </PageGrid>
            )}

            {janela?.tipo === "nova" && <BillFormSheet onClose={() => setJanela(null)} />}
            {janela?.tipo === "editar" && <BillFormSheet bill={janela.conta} onClose={() => setJanela(null)} />}
            {janela?.tipo === "detalhe" && (
                <BillDetailSheet
                    bill={janela.conta}
                    onClose={() => setJanela(null)}
                    onEdit={() => setJanela({ tipo: "editar", conta: janela.conta })}
                />
            )}
        </Page>
    );
};

export default PersonalBills;
