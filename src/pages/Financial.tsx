import { useState } from "react";
import { Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DailyCashPanel } from "@/components/financial/DailyCashPanel";
import { EntryFormSheet } from "@/components/financial/EntryFormSheet";
import { EntriesList } from "@/components/financial/EntriesList";
import { Page, PageGrid } from "@/components/shared/Page";
import { HeroNumber } from "@/components/shared/HeroNumber";
import { SectionCard } from "@/components/shared/SectionCard";
import { FilterPills } from "@/components/shared/FilterPills";
import { ListRow } from "@/components/shared/ListRow";
import { LoadError } from "@/components/shared/LoadError";
import { useFinancialEntries, type FinancialEntry } from "@/hooks/useFinancialEntries";
import { useDashboardData } from "@/hooks/useDashboardData";
import { formatBRL } from "@/lib/financial-utils";

type Tipo = "income" | "expense";

const LISTAS = [
    { id: "expense", label: "Gastos" },
    { id: "income", label: "Entradas" },
] as const;

/** Loja: só dinheiro da loja. Responde "a loja deu dinheiro este mês". */
const Financial = () => {
    const { resumo, isLoading: carregandoResumo, error: erroDoResumo, refetch: recarregarResumo } = useDashboardData();
    const { entries, isLoading, error, refetch, saveEntry, deleteEntry } = useFinancialEntries();
    // Formulário aberto: o tipo do lançamento e, na edição, qual está sendo alterado
    const [formulario, setFormulario] = useState<{ tipo: Tipo; editando: FinancialEntry | null } | null>(null);
    // Lista aberta: o que compõe "Recebido" ou "Gastos"
    const [lista, setLista] = useState<Tipo>("expense");

    const abrirLista = (tipo: Tipo) => {
        setLista(tipo);
        document.getElementById("lancamentos")?.scrollIntoView({ block: "start" });
    };

    return (
        <Page
            title="Loja"
            subtitle="Só o dinheiro da loja. Suas contas pessoais ficam em Minhas contas."
            action={
                <Button onClick={() => setFormulario({ tipo: "expense", editando: null })}>
                    <Minus /> Anotar gasto
                </Button>
            }
        >
            <PageGrid>
                {erroDoResumo ? (
                    <LoadError what="o resumo do mês" message={erroDoResumo} onRetry={() => recarregarResumo()} />
                ) : carregandoResumo || !resumo ? (
                    <Skeleton className="h-80 w-full rounded-2xl" aria-busy="true" />
                ) : (
                    <HeroNumber
                        label="Lucro do mês"
                        value={resumo.lucroDoMes}
                        support="O que você vendeu menos o custo dos produtos e a taxa do cartão"
                        data-testid="lucro-do-mes"
                    >
                        <ListRow title="Vendido" subtitle="Tudo que você vendeu no mês" value={formatBRL(resumo.vendidoNoMes)} to="/sales" data-testid="loja-vendido" />
                        <ListRow title="Recebido" subtitle="Dinheiro que já entrou" value={formatBRL(resumo.recebidoNoMes)} onClick={() => abrirLista("income")} data-testid="loja-recebido" />
                        <ListRow title="A receber" subtitle="Fiado que ainda vai entrar" value={formatBRL(resumo.aReceber)} to="/receivables" data-testid="loja-a-receber" />
                        <ListRow title="Gastos" subtitle="O que a loja pagou" value={formatBRL(resumo.gastosDoMes)} onClick={() => abrirLista("expense")} data-testid="loja-gastos" />
                    </HeroNumber>
                )}

                <DailyCashPanel />

                <div id="lancamentos" className="min-w-0 scroll-mt-4">
                    <SectionCard
                        title={lista === "expense" ? "Gastos anotados" : "Entradas"}
                        headerAction={<FilterPills<Tipo> label="Escolher a lista" options={LISTAS} value={lista} onChange={setLista} />}
                    >
                        <EntriesList
                            entries={entries.filter((e) => e.type === lista)}
                            isLoading={isLoading}
                            error={error}
                            onRetry={refetch}
                            type={lista}
                            onEdit={(e) => setFormulario({ tipo: lista, editando: e })}
                            onAddIncome={() => setFormulario({ tipo: "income", editando: null })}
                        />
                    </SectionCard>
                </div>
            </PageGrid>

            {formulario && (
                <EntryFormSheet
                    open
                    onClose={() => setFormulario(null)}
                    onSave={(dados) => saveEntry(dados, formulario.editando?.id)}
                    onDelete={deleteEntry}
                    type={formulario.tipo}
                    editData={formulario.editando}
                />
            )}
        </Page>
    );
};

export default Financial;
