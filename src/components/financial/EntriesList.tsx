import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Lock, Pencil, Trash2, Wallet } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { LoadError } from "@/components/shared/LoadError";
import { formatDateBR } from "@/lib/dateUtils";
import {
    formatBRL,
    getCategoryLabel,
    getPaymentLabel,
} from "@/lib/financial-utils";
import type { Database } from "@/integrations/supabase/types";

type FinancialEntry = Database["public"]["Tables"]["vora_financial_entries"]["Row"];

interface Props {
    entries: FinancialEntry[];
    isLoading: boolean;
    error: string | null;
    onRetry: () => void;
    type: "income" | "expense";
    onEdit: (entry: FinancialEntry) => void;
    onDelete: (id: string) => void;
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

/** Lançamentos do caixa em lista. Só o que ela anotou à mão pode ser alterado ou apagado. */
export function EntriesList({ entries, isLoading, error, onRetry, type, onEdit, onDelete }: Props) {
    const [page, setPage] = useState(0);
    const [toDelete, setToDelete] = useState<FinancialEntry | null>(null);
    const totalPages = Math.ceil(entries.length / PAGE_SIZE);
    const paginated = entries.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-32">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
        );
    }

    if (error) {
        return <LoadError what="os lançamentos" message={error} onRetry={onRetry} />;
    }

    if (entries.length === 0) {
        return (
            <div className="rounded-2xl border border-border bg-card">
                <EmptyState
                    icon={Wallet}
                    title={type === "income" ? "Nenhuma entrada ainda" : "Nenhum gasto anotado"}
                    text={type === "income" ? "Vendas e parcelas recebidas aparecem aqui sozinhas." : "Anote o que a loja gastou para o lucro ficar certo."}
                />
            </div>
        );
    }

    return (
        <div className="space-y-3">
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                {paginated.map((entry) => {
                    const manual = entry.source === "manual";
                    const detalhe = [
                        formatDateBR(entry.entry_date),
                        entry.description,
                        type === "income" && entry.payment_method ? getPaymentLabel(entry.payment_method) : null,
                    ].filter(Boolean).join(", ");
                    return (
                        <li key={entry.id} className="flex min-h-16 items-center gap-2 py-2 pl-4 pr-2" data-testid="lancamento">
                            <div className="min-w-0 flex-1">
                                <p className="line-clamp-2 break-words text-base font-medium">{getCategoryLabel(entry.category)}</p>
                                <p className="line-clamp-2 break-words text-sm text-muted-foreground">{detalhe}</p>
                            </div>
                            <p className="shrink-0 text-base font-semibold tabular-nums">
                                {formatBRL(type === "income" ? entry.net_amount ?? entry.amount : entry.amount)}
                            </p>
                            {manual ? (
                                <div className="flex shrink-0">
                                    <Button variant="ghost" size="icon" aria-label={`Editar ${getCategoryLabel(entry.category)}`} onClick={() => onEdit(entry)}>
                                        <Pencil />
                                    </Button>
                                    <Button variant="ghost" size="icon" className="text-destructive-text" aria-label={`Apagar ${getCategoryLabel(entry.category)}`} onClick={() => setToDelete(entry)}>
                                        <Trash2 />
                                    </Button>
                                </div>
                            ) : (
                                <span className="flex shrink-0 items-center gap-1 pr-2 text-caption text-muted-foreground" title={ORIGENS[entry.source] ?? "Lançado pelo sistema."}>
                                    <Lock className="size-3.5" aria-hidden /> Automático
                                </span>
                            )}
                        </li>
                    );
                })}
            </ul>

            {totalPages > 1 && (
                <div className="flex items-center justify-between text-caption text-muted-foreground">
                    <span>{entries.length === 1 ? "1 lançamento" : `${entries.length} lançamentos`}</span>
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
                            Anterior
                        </Button>
                        <span className="flex items-center px-2">
                            {page + 1} / {totalPages}
                        </span>
                        <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>
                            Próxima
                        </Button>
                    </div>
                </div>
            )}

            <ConfirmDeleteDialog
                open={!!toDelete}
                title={type === "income" ? "Apagar esta entrada?" : "Apagar este gasto?"}
                description={toDelete ? `${getCategoryLabel(toDelete.category)} de ${formatBRL(toDelete.amount)}, em ${formatDateBR(toDelete.entry_date)}. Ela sai do caixa e não dá para desfazer.` : ""}
                onCancel={() => setToDelete(null)}
                onConfirm={() => {
                    if (toDelete) onDelete(toDelete.id);
                    setToDelete(null);
                }}
            />
        </div>
    );
}
