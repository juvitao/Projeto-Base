import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Loader2 } from "lucide-react";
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
        <Sheet open onOpenChange={(aberto) => !aberto && onClose()}>
            <SheetContent className="w-full sm:max-w-md overflow-y-auto">
                <SheetHeader>
                    <SheetTitle>Movimentações</SheetTitle>
                    <SheetDescription>{item.product_name}. Hoje: {item.quantity} em estoque.</SheetDescription>
                </SheetHeader>
                <div className="mt-6">
                    {error ? (
                        <LoadError what="as movimentações" message={error} onRetry={refetch} />
                    ) : isLoading ? (
                        <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
                    ) : movements.length === 0 ? (
                        <p className="py-10 text-center text-sm text-muted-foreground">
                            Nenhuma movimentação registrada. O que entrou antes desta versão do sistema não tem histórico.
                        </p>
                    ) : (
                        <ul className="divide-y">
                            {movements.map((m) => (
                                <li key={m.id} className="flex items-start justify-between gap-3 py-3">
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium">{TIPOS[m.kind]}</p>
                                        <p className="text-caption text-muted-foreground">
                                            {formatDateBR(m.created_at)}
                                            {m.kind === "entrada" && m.unit_cost > 0 && `, ${formatBRL(m.unit_cost)} cada`}
                                        </p>
                                        {m.reason && m.kind === "ajuste" && <p className="text-caption text-muted-foreground break-words">{m.reason}</p>}
                                    </div>
                                    <span className={`shrink-0 text-sm font-semibold tabular-nums ${m.quantity_delta > 0 ? "text-primary" : "text-destructive-text"}`}>
                                        {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    );
}
