import { useState } from "react";
import { Lock, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import { FormSheet } from "@/components/shared/FormSheet";
import { ListRow } from "@/components/shared/ListRow";
import { LoadError } from "@/components/shared/LoadError";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { StatusTag } from "@/components/shared/StatusTag";
import { formatDateBR } from "@/lib/dateUtils";
import { formatBRL, getCategoryLabel, getPaymentLabel, descricaoCurta } from "@/lib/financial-utils";
import type { FinancialEntry } from "@/hooks/useFinancialEntries";

interface Props {
    entries: FinancialEntry[];
    isLoading: boolean;
    error: string | null;
    onRetry: () => void;
    type: "income" | "expense";
    /** Abre o formulário do lançamento anotado à mão (é lá que ele é alterado ou apagado). */
    onEdit: (entry: FinancialEntry) => void;
    /** Anotar dinheiro que entrou sem ser de venda. */
    onAddIncome: () => void;
}

const PAGE_SIZE = 10;

/** De onde veio o lançamento que o sistema gravou sozinho, e onde ele é desfeito. */
const ORIGENS: Record<string, string> = {
    venda: "Veio de uma venda. Para desfazer, cancele a venda em Vendas.",
    entrada_fiado: "Entrada de uma venda no fiado. Para desfazer, cancele a venda em Vendas.",
    recebimento: "Recebimento de parcela. Para desfazer, estorne na parcela, em Cobranças.",
    reposicao: "Veio de uma entrada de estoque.",
    estorno: "Devolução de uma venda cancelada.",
};

/**
 * Linhas dos lançamentos da loja, para dentro de um SectionCard. A linha anotada à mão abre o
 * formulário; a que o sistema gravou sozinho abre uma folha que explica de onde ela veio.
 */
export function EntriesList({ entries, isLoading, error, onRetry, type, onEdit, onAddIncome }: Props) {
    const [mostrando, setMostrando] = useState(PAGE_SIZE);
    const [automatico, setAutomatico] = useState<FinancialEntry | null>(null);
    const valorDe = (e: FinancialEntry) => formatBRL(Number(type === "income" ? e.net_amount ?? e.amount : e.amount));

    if (isLoading) return <ListSkeleton />;
    if (error) return <LoadError what="os lançamentos" message={error} onRetry={onRetry} className="rounded-none border-0" />;

    const anotarEntrada = type === "income" && (
        <div className="px-2">
            <Button variant="link" size="sm" className="px-2" onClick={onAddIncome}>Anotar entrada que não veio de venda</Button>
        </div>
    );

    if (entries.length === 0) {
        return (
            <>
                <EmptyState
                    icon={Wallet}
                    title={type === "income" ? "Nenhuma entrada ainda" : "Nenhum gasto anotado"}
                    text={type === "income" ? "Vendas e parcelas recebidas aparecem aqui sozinhas." : "Anote o que a loja gastou para o lucro ficar certo."}
                />
                {anotarEntrada}
            </>
        );
    }

    return (
        <>
            {entries.slice(0, mostrando).map((entry) => {
                const manual = entry.source === "manual";
                return (
                    <ListRow
                        key={entry.id}
                        data-testid="lancamento"
                        title={getCategoryLabel(entry.category)}
                        subtitle={[
                            formatDateBR(entry.entry_date),
                            descricaoCurta(entry.description, entry.category),
                            type === "income" && entry.payment_method ? getPaymentLabel(entry.payment_method) : null,
                        ].filter(Boolean).join(" · ")}
                        value={valorDe(entry)}
                        tag={manual ? undefined : <StatusTag tone="neutro" icon={Lock}>Automático</StatusTag>}
                        onClick={() => (manual ? onEdit(entry) : setAutomatico(entry))}
                    />
                );
            })}
            {entries.length > mostrando && (
                <div className="px-2">
                    <Button variant="link" size="sm" className="px-2" onClick={() => setMostrando((n) => n + PAGE_SIZE)}>Mostrar mais</Button>
                </div>
            )}
            {anotarEntrada}

            <FormSheet
                open={!!automatico}
                onClose={() => setAutomatico(null)}
                title={automatico ? getCategoryLabel(automatico.category) : ""}
                description={automatico ? formatDateBR(automatico.entry_date) : undefined}
            >
                {automatico && (
                    <>
                        <p className="text-hero tabular-nums">{valorDe(automatico)}</p>
                        {automatico.description && <p className="text-base">{automatico.description}</p>}
                        <p className="text-sm text-muted-foreground">
                            O sistema anotou sozinho. {ORIGENS[automatico.source] ?? "Não dá para alterar por aqui."}
                        </p>
                    </>
                )}
            </FormSheet>
        </>
    );
}
