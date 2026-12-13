import { useState } from "react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Edit2, Lock, Trash2, Loader2 } from "lucide-react";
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

export function EntriesTable({ entries, isLoading, error, onRetry, type, onEdit, onDelete }: Props) {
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
            <div className="flex items-center justify-center h-32 text-muted-foreground">
                Nenhum lançamento registrado.
            </div>
        );
    }

    return (
        <div className="space-y-3">
            <div className="rounded-lg border overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Data</TableHead>
                            <TableHead>Categoria</TableHead>
                            <TableHead className="hidden sm:table-cell">Descrição</TableHead>
                            {type === "income" && <TableHead className="hidden sm:table-cell">Pagamento</TableHead>}
                            <TableHead className="text-right">Valor</TableHead>
                            {type === "income" && <TableHead className="text-right hidden sm:table-cell">Líquido</TableHead>}
                            <TableHead className="w-20"></TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {paginated.map((entry) => (
                            <TableRow key={entry.id}>
                                <TableCell className="whitespace-nowrap text-xs sm:text-sm">
                                    {formatDateBR(entry.entry_date)}
                                </TableCell>
                                <TableCell className="text-xs sm:text-sm">
                                    {getCategoryLabel(entry.category)}
                                </TableCell>
                                <TableCell className="hidden sm:table-cell text-xs text-muted-foreground max-w-[180px] truncate">
                                    {entry.description || "Sem descrição"}
                                </TableCell>
                                {type === "income" && (
                                    <TableCell className="hidden sm:table-cell text-xs">
                                        {getPaymentLabel(entry.payment_method ?? "")}
                                        {(entry.card_fee_percent ?? 0) > 0 && (
                                            <span className="text-muted-foreground ml-1">({entry.card_fee_percent}%)</span>
                                        )}
                                    </TableCell>
                                )}
                                <TableCell className="text-right font-medium text-xs sm:text-sm">
                                    {formatBRL(entry.amount)}
                                </TableCell>
                                {type === "income" && (
                                    <TableCell className="text-right hidden sm:table-cell text-xs text-emerald-500 font-medium">
                                        {formatBRL(entry.net_amount ?? entry.amount)}
                                    </TableCell>
                                )}
                                <TableCell>
                                    {entry.source === "manual" ? (
                                        <div className="flex gap-1 justify-end">
                                            <Button variant="ghost" size="icon" className="h-7 w-7 active:scale-90 transition-transform" title="Editar" onClick={() => onEdit(entry)}>
                                                <Edit2 className="h-3.5 w-3.5" />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive active:scale-90 transition-transform" title="Excluir" onClick={() => setToDelete(entry)}>
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    ) : (
                                        <span
                                            className="flex items-center justify-end gap-1 text-[11px] text-muted-foreground"
                                            title={ORIGENS[entry.source] ?? "Lançado pelo sistema."}
                                        >
                                            <Lock className="h-3 w-3" /> Automático
                                        </span>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>

            {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{entries.length} lançamento(s)</span>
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
                title={type === "income" ? "Excluir esta receita?" : "Excluir esta despesa?"}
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
