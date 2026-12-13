import { useEffect, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
    AlertCircle,
    Archive,
    ArchiveRestore,
    Cake,
    Calendar,
    Check,
    CircleDollarSign,
    Loader2,
    Mail,
    MapPin,
    Pencil,
    Phone,
    Save,
    ShoppingCart,
    StickyNote,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatBRL } from "@/lib/financial-utils";
import { formatDateBR } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { LoadError } from "@/components/shared/LoadError";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { ClientFormDialog } from "@/components/clients/ClientFormDialog";
import {
    useArchiveClient,
    useClientHistory,
    useSaveClientNotes,
    type ClienteDaLista,
    type ParcelaDaCliente,
} from "@/hooks/useClients";

interface ClientDetailModalProps {
    /** Cliente aberta, vinda da lista em cache: editar ou arquivar reflete aqui na hora. */
    client: ClienteDaLista | null;
    onClose: () => void;
    /** Abre a ficha de outra cliente (a dona de um telefone repetido). */
    onOpenOther: (clientId: string) => void;
}

const PAYMENT_LABELS: Record<string, string> = {
    dinheiro: "Dinheiro",
    pix: "Pix",
    debito: "Débito",
    credito: "Crédito",
    fiado: "Fiado",
};

/** Situação da parcela pelo que a view entrega: o atraso é calculado no banco, não gravado. */
function situacaoDaParcela(p: ParcelaDaCliente): { texto: string; classe: string; icone?: typeof Check } {
    if (p.status === "paid") return { texto: "Pago", classe: "bg-primary/10 text-primary", icone: Check };
    if (p.status === "cancelled") return { texto: "Cancelada", classe: "bg-muted text-muted-foreground" };
    if (p.is_overdue) return { texto: "Atrasado", classe: "bg-destructive/10 text-destructive", icone: AlertCircle };
    return { texto: "Em dia", classe: "bg-muted text-muted-foreground" };
}

function prazoDaParcela(p: ParcelaDaCliente): string {
    if (p.status === "paid" || p.status === "cancelled") return `Vencimento ${formatDateBR(p.due_date)}`;
    if (p.is_overdue) return p.days_overdue === 1 ? "Venceu ontem" : `Venceu há ${p.days_overdue} dias`;
    return `Vence ${formatDateBR(p.due_date)}`;
}

export function ClientDetailModal({ client, onClose, onOpenOther }: ClientDetailModalProps) {
    const { toast } = useToast();
    const { sales, receivables, isLoading, error: historyError, refetch } = useClientHistory(client?.id ?? null);
    const { saveNotes, isSavingNotes } = useSaveClientNotes();
    const { archiveClient, isArchiving } = useArchiveClient();
    const [notes, setNotes] = useState("");
    const [editOpen, setEditOpen] = useState(false);
    const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);

    // A anotação acompanha a cliente aberta e o que estiver gravado nela
    useEffect(() => {
        setNotes(client?.notes ?? "");
    }, [client?.id, client?.notes]);

    if (!client) return null;

    const arquivada = !!client.archived_at;
    const anotacaoMudou = notes.trim() !== (client.notes ?? "").trim();

    const handleSaveNotes = async () => {
        try {
            await saveNotes({ id: client.id, notes });
            toast({ title: "Anotação salva" });
        } catch (err) {
            toast({ title: "A anotação não foi salva", description: traduzErro(err), variant: "destructive" });
        }
    };

    const handleArchive = async (arquivar: boolean) => {
        setConfirmArchiveOpen(false);
        try {
            await archiveClient({ id: client.id, arquivar });
            toast({ title: arquivar ? "Cliente arquivada" : "Cliente reativada" });
            if (arquivar) onClose();
        } catch (err) {
            toast({
                title: arquivar ? "A cliente não foi arquivada" : "A cliente não foi reativada",
                description: traduzErro(err),
                variant: "destructive",
            });
        }
    };

    return (
        <Dialog open onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="sm:max-w-3xl max-h-[92vh] p-0 gap-0 overflow-hidden">
                <DialogHeader className="p-6 pb-0 text-left">
                    <div className="flex items-start justify-between gap-3 pr-8">
                        <div className="min-w-0">
                            <DialogTitle className="text-xl font-semibold tracking-tight truncate">{client.name}</DialogTitle>
                            <DialogDescription className="sr-only">Dados, anotações, compras e parcelas da cliente.</DialogDescription>
                            {arquivada && (
                                <Badge variant="outline" className="mt-1.5 gap-1 text-muted-foreground">
                                    <Archive className="w-3 h-3" /> Arquivada em {formatDateBR(client.archived_at)}
                                </Badge>
                            )}
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="shrink-0 gap-1.5 active:scale-95 transition-transform"
                            onClick={() => setEditOpen(true)}
                        >
                            <Pencil className="w-3.5 h-3.5" /> Editar
                        </Button>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm text-muted-foreground">
                        {client.phone && <span className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" />{client.phone}</span>}
                        {client.email && <span className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" />{client.email}</span>}
                        {client.address && <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{client.address}</span>}
                        {client.birth_date && <span className="flex items-center gap-1.5"><Cake className="w-3.5 h-3.5" />Aniversário {formatDateBR(client.birth_date).slice(0, 5)}</span>}
                        {client.created_at && <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" />Cliente desde {formatDateBR(client.created_at)}</span>}
                    </div>
                </DialogHeader>

                <div className="px-6 py-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <Numero rotulo="Já comprou" valor={formatBRL(client.total_purchased)} />
                    <Numero rotulo="Deve" valor={client.open_balance > 0 ? formatBRL(client.open_balance) : "Está em dia"} />
                    <Numero rotulo="Atrasado" valor={formatBRL(client.overdue_balance)} alerta={client.overdue_balance > 0} />
                    <Numero rotulo="Última compra" valor={client.last_sale_at ? formatDateBR(client.last_sale_at) : "Nenhuma"} />
                </div>

                <Separator />

                <ScrollArea className="flex-1 max-h-[52vh]">
                    <div className="p-6 space-y-6">
                        <section>
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-sm font-semibold flex items-center gap-2">
                                    <StickyNote className="w-4 h-4 text-muted-foreground" /> Anotações
                                </h3>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 gap-1.5 active:scale-95 transition-transform"
                                    onClick={handleSaveNotes}
                                    disabled={isSavingNotes || !anotacaoMudou || notes.length > 2000}
                                >
                                    {isSavingNotes ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                    Salvar
                                </Button>
                            </div>
                            <Textarea
                                aria-label="Anotações da cliente"
                                placeholder="Preferências, recados, o que ela gosta"
                                className="min-h-[80px] text-sm resize-none"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                            />
                            {notes.length > 2000 && (
                                <p role="alert" className="mt-1 text-xs text-destructive">Anotação longa demais: o limite é 2.000 letras.</p>
                            )}
                        </section>

                        <Separator />

                        {isLoading ? (
                            <div className="flex items-center justify-center py-10">
                                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                            </div>
                        ) : historyError ? (
                            <LoadError what="as compras e parcelas" message={historyError} onRetry={() => refetch()} />
                        ) : (
                            <>
                                <section>
                                    <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                                        <ShoppingCart className="w-4 h-4 text-muted-foreground" /> Compras ({sales.length})
                                    </h3>
                                    {sales.length === 0 ? (
                                        <p className="text-sm text-muted-foreground">Ela ainda não comprou nada.</p>
                                    ) : (
                                        <div className="space-y-2">
                                            {sales.map((sale) => {
                                                const cancelada = sale.status === "cancelled";
                                                return (
                                                    <div key={sale.id} className="border rounded-xl p-3 space-y-2">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="text-sm font-medium">{formatDateBR(sale.sale_day)}</span>
                                                                <Badge variant="outline" className="text-xs">
                                                                    {PAYMENT_LABELS[sale.payment_method] ?? sale.payment_method}
                                                                </Badge>
                                                                {cancelada && <Badge variant="secondary" className="text-xs">Cancelada</Badge>}
                                                            </div>
                                                            <span className={`text-sm font-semibold tabular-nums ${cancelada ? "line-through text-muted-foreground" : ""}`}>
                                                                {formatBRL(sale.total_amount)}
                                                            </span>
                                                        </div>
                                                        {sale.items.length > 0 && (
                                                            <div className="space-y-0.5">
                                                                {sale.items.map((item, idx) => (
                                                                    <div key={idx} className="flex justify-between text-xs text-muted-foreground">
                                                                        <span>{item.quantity}× {item.name}</span>
                                                                        <span className="tabular-nums">{formatBRL(item.quantity * item.unit_price)}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                        {sale.notes && (
                                                            <p className="text-xs text-muted-foreground border-t pt-2">Observação: {sale.notes}</p>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </section>

                                {receivables.length > 0 && (
                                    <>
                                        <Separator />
                                        <section>
                                            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                                                <CircleDollarSign className="w-4 h-4 text-muted-foreground" /> Parcelas ({receivables.length})
                                            </h3>
                                            <div className="space-y-1.5">
                                                {receivables.map((recv) => {
                                                    const situacao = situacaoDaParcela(recv);
                                                    const Icone = situacao.icone;
                                                    const aberta = recv.status === "pending";
                                                    return (
                                                        <div key={recv.id} className="flex items-center justify-between gap-3 border rounded-lg px-3 py-2">
                                                            <div className="min-w-0">
                                                                <p className="text-sm font-medium">
                                                                    {recv.installment_number ? `Parcela ${recv.installment_number}` : "Cobrança avulsa"}
                                                                    {recv.sale_display_id ? `, venda ${recv.sale_display_id}` : ""}
                                                                </p>
                                                                <p className="text-xs text-muted-foreground">
                                                                    {prazoDaParcela(recv)}
                                                                    {recv.deferral_count > 0 && `, adiada ${recv.deferral_count} ${recv.deferral_count === 1 ? "vez" : "vezes"}`}
                                                                </p>
                                                            </div>
                                                            <div className="text-right shrink-0 space-y-1">
                                                                <p className="text-sm font-semibold tabular-nums">{formatBRL(recv.amount_due)}</p>
                                                                {aberta && recv.balance < recv.amount_due && (
                                                                    <p className="text-xs text-muted-foreground tabular-nums">Falta {formatBRL(recv.balance)}</p>
                                                                )}
                                                                <span className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium ${situacao.classe}`}>
                                                                    {Icone && <Icone className="w-3.5 h-3.5" />}
                                                                    {situacao.texto}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </section>
                                    </>
                                )}
                            </>
                        )}

                        <Separator />

                        {arquivada ? (
                            <Button
                                variant="ghost"
                                className="gap-2 text-primary active:scale-95 transition-transform"
                                onClick={() => handleArchive(false)}
                                disabled={isArchiving}
                            >
                                {isArchiving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArchiveRestore className="w-4 h-4" />}
                                Reativar cliente
                            </Button>
                        ) : (
                            <Button
                                variant="ghost"
                                className="gap-2 text-destructive hover:text-destructive active:scale-95 transition-transform"
                                onClick={() => setConfirmArchiveOpen(true)}
                                disabled={isArchiving}
                            >
                                {isArchiving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
                                Arquivar cliente
                            </Button>
                        )}
                    </div>
                </ScrollArea>
            </DialogContent>

            <ClientFormDialog
                open={editOpen}
                onClose={() => setEditOpen(false)}
                client={client}
                onUseExisting={(outra) => onOpenOther(outra.id)}
                useExistingLabel="Abrir o cadastro dela"
                offerArchived
            />

            <ConfirmDeleteDialog
                open={confirmArchiveOpen}
                title={`Arquivar ${client.name}?`}
                description={client.open_balance > 0
                    ? `Ela ainda deve ${formatBRL(client.open_balance)}. As parcelas continuam em Cobranças. Ela some da lista e da busca da venda, e você pode reativar quando quiser.`
                    : "Ela some da lista e da busca da venda. As compras dela continuam no histórico, e você pode reativar quando quiser."}
                confirmLabel="Arquivar cliente"
                onCancel={() => setConfirmArchiveOpen(false)}
                onConfirm={() => handleArchive(true)}
            />
        </Dialog>
    );
}

function Numero({ rotulo, valor, alerta }: { rotulo: string; valor: string; alerta?: boolean }) {
    return (
        <div className="border rounded-lg p-2.5">
            <p className="text-xs text-muted-foreground">{rotulo}</p>
            <p className={`text-base font-semibold tabular-nums mt-0.5 flex items-center gap-1 ${alerta ? "text-destructive" : "text-foreground"}`}>
                {alerta && <AlertCircle className="w-4 h-4" />}
                {valor}
            </p>
        </div>
    );
}
