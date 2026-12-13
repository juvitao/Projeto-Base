import { useState } from "react";
import { Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DailyCashPanel } from "@/components/financial/DailyCashPanel";
import { EntryFormDialog } from "@/components/financial/EntryFormDialog";
import { EntriesList } from "@/components/financial/EntriesList";
import { HeroNumber } from "@/components/shared/HeroNumber";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import { LoadError } from "@/components/shared/LoadError";
import { useFinancialEntries, type FinancialEntry } from "@/hooks/useFinancialEntries";
import { useDashboardData } from "@/hooks/useDashboardData";
import { formatBRL } from "@/lib/financial-utils";

type Tipo = "income" | "expense";

const TITULO_DA_LISTA: Record<Tipo, string> = { income: "Entradas", expense: "Gastos" };

/** Loja: só dinheiro da loja. Responde "a loja deu dinheiro este mês". */
const Financial = () => {
    const { resumo, isLoading: carregandoResumo, error: erroDoResumo, refetch: recarregarResumo } = useDashboardData();
    const { entries, isLoading, error, refetch, saveEntry, deleteEntry } = useFinancialEntries();
    // Formulário aberto: o tipo do lançamento e, na edição, qual está sendo alterado
    const [formulario, setFormulario] = useState<{ tipo: Tipo; editando: FinancialEntry | null } | null>(null);
    // Lista aberta embaixo do resumo: o que compõe "Recebido" ou "Gastos"
    const [lista, setLista] = useState<Tipo>("expense");

    const abrirLista = (tipo: Tipo) => {
        setLista(tipo);
        document.getElementById("lancamentos")?.scrollIntoView({ block: "start" });
    };

    return (
        <div className="space-y-6">
            <div className="flex min-h-14 flex-wrap items-center justify-between gap-3">
                <h1 className="text-title">Loja</h1>
                <Button onClick={() => setFormulario({ tipo: "expense", editando: null })}>
                    <Minus /> Anotar gasto
                </Button>
            </div>

            {erroDoResumo ? (
                <LoadError what="o resumo do mês" message={erroDoResumo} onRetry={() => recarregarResumo()} />
            ) : carregandoResumo || !resumo ? (
                <div className="space-y-2" aria-busy="true">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-10 w-40" />
                    <Skeleton className="h-40 w-full rounded-2xl" />
                </div>
            ) : (
                <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
                    <div className="min-w-0 space-y-6">
                        <HeroNumber
                            label="Lucro do mês"
                            value={resumo.lucroDoMes}
                            support="O que você vendeu menos o custo dos produtos e a taxa do cartão"
                            data-testid="lucro-do-mes"
                        />
                        <SectionCard title="Este mês">
                            <ListRow title="Vendido" value={formatBRL(resumo.vendidoNoMes)} to="/sales" data-testid="loja-vendido" />
                            <ListRow title="Recebido" subtitle="Dinheiro que já entrou" value={formatBRL(resumo.recebidoNoMes)} onClick={() => abrirLista("income")} data-testid="loja-recebido" />
                            <ListRow title="A receber" value={formatBRL(resumo.aReceber)} to="/receivables" data-testid="loja-a-receber" />
                            <ListRow title="Gastos" value={formatBRL(resumo.gastosDoMes)} onClick={() => abrirLista("expense")} data-testid="loja-gastos" />
                        </SectionCard>
                    </div>
                    <div className="min-w-0">
                        <DailyCashPanel />
                    </div>
                </div>
            )}

            <section id="lancamentos" className="scroll-mt-4 space-y-2" aria-labelledby="titulo-lancamentos">
                <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
                    <h2 id="titulo-lancamentos" className="text-section">{TITULO_DA_LISTA[lista]}</h2>
                    <div className="flex gap-2" role="group" aria-label="Escolher a lista">
                        {(["expense", "income"] as const).map((tipo) => (
                            <button
                                key={tipo}
                                type="button"
                                aria-pressed={lista === tipo}
                                onClick={() => setLista(tipo)}
                                className={`h-11 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-transform active:scale-[0.97] ${lista === tipo ? "bg-foreground text-background border-foreground" : "bg-card border-border hover:bg-muted"}`}
                            >
                                {TITULO_DA_LISTA[tipo]}
                            </button>
                        ))}
                    </div>
                </div>
                <EntriesList
                    entries={entries.filter((e) => e.type === lista)}
                    isLoading={isLoading}
                    error={error}
                    onRetry={refetch}
                    type={lista}
                    onEdit={(e) => setFormulario({ tipo: lista, editando: e })}
                    onDelete={deleteEntry}
                />
                {lista === "income" && (
                    <Button variant="link" size="sm" className="px-2" onClick={() => setFormulario({ tipo: "income", editando: null })}>
                        Anotar entrada que não veio de venda
                    </Button>
                )}
            </section>

            <p className="text-caption text-muted-foreground">Suas contas pessoais ficam em Minhas contas.</p>

            {formulario && (
                <EntryFormDialog
                    open
                    onClose={() => setFormulario(null)}
                    onSave={(dados) => saveEntry(dados, formulario.editando?.id)}
                    type={formulario.tipo}
                    editData={formulario.editando}
                />
            )}
        </div>
    );
};

export default Financial;
