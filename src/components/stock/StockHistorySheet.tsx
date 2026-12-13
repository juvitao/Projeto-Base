import { FormSheet } from "@/components/shared/FormSheet";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import { History } from "lucide-react";
import { useStockHistory, type ItemDeEstoque, type MovimentoDeEstoque } from "@/hooks/useInventory";
import { LoadError } from "@/components/shared/LoadError";
import { formatDateBR } from "@/lib/dateUtils";
import { formatBRL } from "@/lib/financial-utils";

const TIPOS: Record<MovimentoDeEstoque["kind"], string> = {
    entrada: "Entrada",
    saida_venda: "Venda",
    estorno_venda: "Venda desfeita",
    ajuste: "Ajuste",
};

interface Props {
    item: ItemDeEstoque;
    onClose: () => void;
}

/** Movimentações de um produto: cada entrada, venda, venda desfeita e ajuste, com data e motivo. */
export function StockHistorySheet({ item, onClose }: Props) {
    const { movements, isLoading, error, refetch } = useStockHistory(item.id);

    return (
        <FormSheet open onClose={onClose} title="Movimentações" description={`${item.product_name}. Hoje: ${item.quantity} em estoque.`}>
            <SectionCard title="Do mais novo para o mais antigo" className="h-auto">
                {error ? (
                    <LoadError what="as movimentações" message={error} onRetry={refetch} className="rounded-none border-0" />
                ) : isLoading ? (
                    <ListSkeleton />
                ) : movements.length === 0 ? (
                    <EmptyState icon={History} title="Nenhuma movimentação registrada" text="O que entrou antes desta versão do sistema não tem histórico." />
                ) : (
                    movements.map((m) => (
                        <ListRow
                            key={m.id}
                            title={TIPOS[m.kind]}
                            subtitle={
                                <>
                                    {formatDateBR(m.created_at)}
                                    {m.kind === "entrada" && m.unit_cost > 0 && `, ${formatBRL(m.unit_cost)} cada`}
                                    {m.reason && m.kind === "ajuste" && <span className="block">{m.reason}</span>}
                                </>
                            }
                            value={m.quantity_delta > 0 ? `+${m.quantity_delta}` : `${m.quantity_delta}`}
                        />
                    ))
                )}
            </SectionCard>
        </FormSheet>
    );
}
