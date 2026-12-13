import { Fragment, useEffect, useState } from "react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Ban, ChevronDown, ChevronRight, Loader2, MoreVertical, Save, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatBRL } from "@/lib/financial-utils";
import { formatDateBR } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { saleNotesSchema } from "@/lib/schemas/sale";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { CancelSaleDialog } from "@/components/sales/CancelSaleDialog";
import { efeitosDeDesfazer, useSaleActions, type Venda } from "@/hooks/useSales";

interface Props {
    sales: Venda[];
    isLoading: boolean;
}

const PAGE_SIZE = 10;

const PAGAMENTOS: Record<string, { rotulo: string; classe: string }> = {
    dinheiro: { rotulo: "Dinheiro", classe: "bg-emerald-500/20 text-emerald-400" },
    pix: { rotulo: "Pix", classe: "bg-cyan-500/20 text-cyan-400" },
    debito: { rotulo: "Débito", classe: "bg-blue-500/20 text-blue-400" },
    credito: { rotulo: "Crédito", classe: "bg-orange-500/20 text-orange-400" },
    fiado: { rotulo: "Fiado", classe: "bg-red-500/20 text-red-400" },
};

function PaymentBadge({ method }: { method: string }) {
    const pagamento = PAGAMENTOS[method.startsWith("credito") ? "credito" : method];
    return (
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${pagamento?.classe ?? "bg-muted text-muted-foreground"}`}>
            {pagamento?.rotulo ?? method}
        </span>
    );
}

function situacaoDaVenda(sale: Venda): { texto: string; classe: string } {
    if (sale.status === "cancelled") return { texto: "Cancelada", classe: "text-muted-foreground" };
    if (sale.open_balance > 0) return { texto: "A receber", classe: "text-yellow-500" };
    return { texto: "Pago", classe: "text-emerald-500" };
}

/** Item sem custo cadastrado não tem lucro confiável: a tela diz isso em vez de mostrar 100% de margem. */
function textoDaMargem(sale: Venda): string {
    if (sale.items_without_cost > 0) return "custo não informado";
    return sale.margin_percent == null ? "" : `${sale.margin_percent.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

function SaleNotes({ sale }: { sale: Venda }) {
    const { toast } = useToast();
    const { saveSaleNotes, isSavingNotes } = useSaleActions();
    const [notes, setNotes] = useState(sale.notes ?? "");

    useEffect(() => {
        setNotes(sale.notes ?? "");
    }, [sale.notes]);

    const mudou = notes.trim() !== (sale.notes ?? "").trim();
    const salvar = async () => {
        const parsed = saleNotesSchema.safeParse(notes);
        if (!parsed.success) {
            toast({ title: "A observação não foi salva", description: parsed.error.issues[0]?.message, variant: "destructive" });
            return;
        }
        try {
            await saveSaleNotes({ id: sale.id, notes: parsed.data });
            toast({ title: "Observação salva" });
        } catch (err) {
            toast({ title: "A observação não foi salva", description: traduzErro(err), variant: "destructive" });
        }
    };

    return (
        <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground">Observação</p>
            <div className="flex items-start gap-2">
                <Textarea
                    aria-label={`Observação da venda ${sale.display_id}`}
                    placeholder="Ex.: entregar sábado"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    maxLength={500}
                    className="text-xs resize-none bg-background"
                />
                <Button variant="outline" size="sm" className="gap-1.5 shrink-0 active:scale-95 transition-transform" onClick={salvar} disabled={!mudou || isSavingNotes}>
                    {isSavingNotes ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Salvar
                </Button>
            </div>
        </div>
    );
}

function SaleRow({ sale, onAskCancel, onAskDelete }: { sale: Venda; onAskCancel: (sale: Venda) => void; onAskDelete: (sale: Venda) => void }) {
    const [open, setOpen] = useState(false);
    const cancelada = sale.status === "cancelled";
    const situacao = situacaoDaVenda(sale);
    const riscado = cancelada ? "line-through text-muted-foreground" : "";

    return (
        <Fragment>
            <TableRow className="cursor-pointer hover:bg-muted/50 active:bg-muted transition-colors" onClick={() => setOpen(!open)}>
                <TableCell className="w-8">
                    <button
                        className="p-0.5 rounded hover:bg-muted active:scale-90 transition-transform"
                        aria-label={open ? "Fechar detalhes" : "Ver detalhes"}
                        aria-expanded={open}
                        onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
                    >
                        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                </TableCell>
                <TableCell className="text-xs font-mono text-muted-foreground">#{sale.display_id}</TableCell>
                <TableCell className={`text-xs sm:text-sm font-medium ${riscado}`}>{sale.client_name ?? "Avulso"}</TableCell>
                <TableCell className="text-xs sm:text-sm whitespace-nowrap">{formatDateBR(sale.sale_day)}</TableCell>
                <TableCell><PaymentBadge method={sale.payment_method} /></TableCell>
                <TableCell className={`text-right font-bold text-xs sm:text-sm tabular-nums ${riscado}`}>{formatBRL(sale.total_amount)}</TableCell>
                <TableCell className={`hidden md:table-cell text-right text-xs sm:text-sm tabular-nums ${riscado}`}>{formatBRL(sale.profit)}</TableCell>
                <TableCell className="hidden md:table-cell text-right text-xs text-muted-foreground tabular-nums">{cancelada ? "" : textoDaMargem(sale)}</TableCell>
                <TableCell>
                    <span className={`text-xs font-semibold ${situacao.classe}`}>{situacao.texto}</span>
                </TableCell>
                <TableCell>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 active:scale-90 transition-transform" aria-label={`Ações da venda ${sale.display_id}`} onClick={(e) => e.stopPropagation()}>
                                <MoreVertical className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                            {!cancelada && (
                                <>
                                    <DropdownMenuItem onSelect={() => onAskCancel(sale)} className="gap-2">
                                        <Ban className="h-4 w-4" /> Cancelar venda
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                </>
                            )}
                            <DropdownMenuItem onSelect={() => onAskDelete(sale)} className="gap-2 text-destructive focus:text-destructive">
                                <Trash2 className="h-4 w-4" /> Excluir de vez
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </TableCell>
            </TableRow>
            {open && (
                <tr>
                    <td colSpan={10} className="p-0">
                        <div className="px-6 py-3 bg-muted/30 border-b space-y-3">
                            {cancelada && (
                                <p className="text-xs text-muted-foreground">Cancelada. Motivo: {sale.cancel_reason ?? "não informado"}</p>
                            )}
                            <div>
                                <p className="text-xs font-semibold text-muted-foreground mb-2">Itens da venda</p>
                                <div className="space-y-1">
                                    {sale.items.map((item) => (
                                        <div key={item.id} className="flex items-center justify-between text-xs">
                                            <span>{item.quantity}x {item.name}</span>
                                            <span className="font-medium tabular-nums">{formatBRL(item.quantity * item.unit_price)}</span>
                                        </div>
                                    ))}
                                    {sale.discount > 0 && (
                                        <div className="flex items-center justify-between text-xs text-red-400 border-t mt-2 pt-1">
                                            <span>Desconto</span>
                                            <span className="tabular-nums">-{formatBRL(sale.discount)}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                                <Detalhe rotulo="Lucro" valor={formatBRL(sale.profit)} />
                                <Detalhe rotulo="Margem" valor={textoDaMargem(sale) || "sem margem"} />
                                {sale.payment_method === "fiado" && (
                                    <>
                                        <Detalhe rotulo="Entrada" valor={sale.down_payment > 0 ? formatBRL(sale.down_payment) : "Sem entrada"} />
                                        <Detalhe rotulo="Falta receber" valor={formatBRL(sale.open_balance)} />
                                    </>
                                )}
                            </div>
                            <SaleNotes sale={sale} />
                        </div>
                    </td>
                </tr>
            )}
        </Fragment>
    );
}

function Detalhe({ rotulo, valor }: { rotulo: string; valor: string }) {
    return (
        <div className="rounded-lg border bg-background px-2.5 py-1.5">
            <p className="text-muted-foreground">{rotulo}</p>
            <p className="font-semibold tabular-nums">{valor}</p>
        </div>
    );
}

export function SalesTable({ sales, isLoading }: Props) {
    const { toast } = useToast();
    const { cancelSale, deleteSale, isCancelling } = useSaleActions();
    const [page, setPage] = useState(0);
    const [toCancel, setToCancel] = useState<Venda | null>(null);
    const [toDelete, setToDelete] = useState<Venda | null>(null);
    const totalPages = Math.ceil(sales.length / PAGE_SIZE);
    const paginaAtual = Math.min(page, Math.max(0, totalPages - 1));
    const paginated = sales.slice(paginaAtual * PAGE_SIZE, (paginaAtual + 1) * PAGE_SIZE);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-32">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
        );
    }

    if (sales.length === 0) {
        return (
            <div className="flex items-center justify-center h-32 text-muted-foreground">
                Nenhuma venda para mostrar.
            </div>
        );
    }

    const confirmarCancelamento = async (dados: { reason: string; devolver_dinheiro: boolean }) => {
        if (!toCancel) return;
        try {
            await cancelSale({ id: toCancel.id, ...dados });
            toast({ title: `Venda #${toCancel.display_id} cancelada` });
            setToCancel(null);
        } catch (err) {
            toast({ title: "A venda não foi cancelada", description: traduzErro(err), variant: "destructive" });
        }
    };

    const confirmarExclusao = async () => {
        if (!toDelete) return;
        const venda = toDelete;
        setToDelete(null);
        try {
            await deleteSale(venda.id);
            toast({ title: `Venda #${venda.display_id} excluída` });
        } catch (err) {
            toast({ title: "A venda não foi excluída", description: traduzErro(err), variant: "destructive" });
        }
    };

    const efeitosDaExclusao = toDelete && toDelete.status === "active" ? efeitosDeDesfazer(toDelete) : [];

    return (
        <div className="space-y-3">
            <div className="rounded-lg border overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-8"></TableHead>
                            <TableHead className="w-16">#</TableHead>
                            <TableHead>Cliente</TableHead>
                            <TableHead>Data</TableHead>
                            <TableHead>Pagamento</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                            <TableHead className="hidden md:table-cell text-right">Lucro</TableHead>
                            <TableHead className="hidden md:table-cell text-right">Margem</TableHead>
                            <TableHead>Situação</TableHead>
                            <TableHead className="w-12"></TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {paginated.map((sale) => (
                            <SaleRow key={sale.id} sale={sale} onAskCancel={setToCancel} onAskDelete={setToDelete} />
                        ))}
                    </TableBody>
                </Table>
            </div>

            {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{sales.length} vendas</span>
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" disabled={paginaAtual === 0} onClick={() => setPage(paginaAtual - 1)}>Anterior</Button>
                        <span className="flex items-center px-2">{paginaAtual + 1} / {totalPages}</span>
                        <Button variant="outline" size="sm" disabled={paginaAtual >= totalPages - 1} onClick={() => setPage(paginaAtual + 1)}>Próxima</Button>
                    </div>
                </div>
            )}

            {toCancel && <CancelSaleDialog sale={toCancel} isCancelling={isCancelling} onClose={() => setToCancel(null)} onConfirm={confirmarCancelamento} />}

            <ConfirmDeleteDialog
                open={!!toDelete}
                title={toDelete ? `Excluir de vez a venda #${toDelete.display_id}?` : ""}
                description={toDelete
                    ? `Use só para venda lançada por engano. A venda de ${formatBRL(toDelete.total_amount)} para ${toDelete.client_name ?? "cliente avulsa"} some da lista, junto com as parcelas e com ${formatBRL(toDelete.received)} que ela pôs no caixa${efeitosDaExclusao.length > 0 ? `; ${efeitosDaExclusao.join(" e ")}` : ""}. Não dá para desfazer.`
                    : ""}
                confirmLabel="Excluir de vez"
                onCancel={() => setToDelete(null)}
                onConfirm={confirmarExclusao}
            />
        </div>
    );
}
