import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { CalendarClock, HandCoins, Loader2, Trash2, Undo2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { prazoDaParcela, tituloDaParcela, useReceivableActions, useReceivableHistory, useReceivables, type RecebimentoDaParcela } from "@/hooks/useReceivables";
import { formatBRL, getPaymentLabel } from "@/lib/financial-utils";
import { formatDateBR } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { mensagemDaParcela } from "@/lib/whatsapp";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { LoadError } from "@/components/shared/LoadError";
import { WhatsAppChargeButton } from "@/components/shared/WhatsAppChargeButton";
import { ReceivableTag } from "@/components/receivables/ReceivableTag";
import { ReceivePaymentDialog } from "@/components/receivables/ReceivePaymentDialog";
import { PostponeDialog } from "@/components/receivables/PostponeDialog";

interface Props {
    /** Parcela aberta. Os dados vêm da lista em cache: receber ou adiar reflete aqui na hora. */
    receivableId: string | null;
    onClose: () => void;
}

/** Folha da parcela: quanto falta, receber, cobrar, adiar, e o histórico do que já aconteceu. */
export function ReceivableDetailDialog({ receivableId, onClose }: Props) {
    const { profile } = useAuth();
    const { toast } = useToast();
    const { receivables } = useReceivables();
    const parcela = receivables.find((r) => r.id === receivableId) ?? null;
    const { payments, deferrals, isLoading, error, refetch } = useReceivableHistory(parcela?.id ?? null);
    const { reversePayment, deleteLooseReceivable, isReversing } = useReceivableActions();
    const [receiving, setReceiving] = useState(false);
    const [postponing, setPostponing] = useState(false);
    const [toReverse, setToReverse] = useState<RecebimentoDaParcela | null>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);

    if (!parcela) return null;

    const aberta = parcela.status === "pending";
    const podeExcluir = aberta && !parcela.sale_id && parcela.amount_paid === 0;

    const estornar = async () => {
        if (!toReverse) return;
        const recebimento = toReverse;
        setToReverse(null);
        try {
            await reversePayment(recebimento.id);
            toast({ title: "Recebimento estornado", description: `${formatBRL(recebimento.amount)} saíram do caixa e voltaram para a parcela.` });
        } catch (err) {
            toast({ title: "O recebimento não foi estornado", description: traduzErro(err), variant: "destructive" });
        }
    };

    const excluir = async () => {
        setConfirmDelete(false);
        try {
            await deleteLooseReceivable(parcela.id);
            toast({ title: "Cobrança excluída" });
            onClose();
        } catch (err) {
            toast({ title: "A cobrança não foi excluída", description: traduzErro(err), variant: "destructive" });
        }
    };

    return (
        <Dialog open onOpenChange={(aberto) => !aberto && onClose()}>
            <DialogContent className="sm:max-w-md max-h-[92vh] overflow-y-auto">
                <DialogHeader className="text-left">
                    <DialogTitle className="pr-6">{parcela.client_name || "Sem cliente"}</DialogTitle>
                    <DialogDescription>
                        {tituloDaParcela(parcela)}
                        {parcela.products ? `. ${parcela.products}` : ""}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-1">
                    <div className="flex items-center justify-between gap-3">
                        <p className="text-3xl font-semibold tabular-nums tracking-tight">{formatBRL(aberta ? parcela.balance : parcela.amount_due)}</p>
                        <ReceivableTag parcela={parcela} />
                    </div>
                    <p className="text-sm text-muted-foreground">{prazoDaParcela(parcela)}</p>
                    {aberta && parcela.amount_paid > 0 && (
                        <p className="text-sm text-muted-foreground">Recebido {formatBRL(parcela.amount_paid)} de {formatBRL(parcela.amount_due)}</p>
                    )}
                    {parcela.deferral_count > 0 && (
                        <p className="text-sm text-muted-foreground">
                            Vencimento original: {formatDateBR(parcela.original_due_date)}. Adiada {parcela.deferral_count} {parcela.deferral_count === 1 ? "vez" : "vezes"}.
                        </p>
                    )}
                    {parcela.notes && <p className="text-sm text-muted-foreground">Observação: {parcela.notes}</p>}
                </div>

                {aberta && (
                    <div className="space-y-2">
                        <Button className="w-full h-11 gap-2 active:scale-95 transition-transform" onClick={() => setReceiving(true)}>
                            <HandCoins className="h-4 w-4" /> Recebi
                        </Button>
                        <div className="grid grid-cols-2 gap-2 items-start">
                            <WhatsAppChargeButton
                                telefone={parcela.client_phone}
                                mensagem={mensagemDaParcela({
                                    nome: parcela.client_name,
                                    saldo: parcela.balance,
                                    vencimento: parcela.due_date,
                                    vencida: parcela.is_overdue,
                                    modelo: profile?.charge_message_template,
                                })}
                                size="default"
                                className="w-full"
                            />
                            <Button variant="outline" className="gap-1.5 active:scale-95 transition-transform" onClick={() => setPostponing(true)}>
                                <CalendarClock className="h-4 w-4" /> Adiar
                            </Button>
                        </div>
                    </div>
                )}

                {isLoading ? (
                    <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
                ) : error ? (
                    <LoadError what="o histórico da parcela" message={error} onRetry={() => refetch()} />
                ) : (
                    <>
                        {payments.length > 0 && (
                            <section className="space-y-2">
                                <Separator />
                                <h3 className="text-sm font-semibold">O que já entrou</h3>
                                {payments.map((r) => (
                                    <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
                                        <div>
                                            <p className="font-medium tabular-nums">{formatBRL(r.amount)}</p>
                                            <p className="text-caption text-muted-foreground">{formatDateBR(r.paid_on)}, {getPaymentLabel(r.payment_method)}</p>
                                        </div>
                                        {parcela.status !== "cancelled" && (
                                            <Button variant="ghost" size="sm" className="gap-1.5 text-destructive-text hover:text-destructive-text active:scale-95 transition-transform" onClick={() => setToReverse(r)} disabled={isReversing}>
                                                <Undo2 className="h-3.5 w-3.5" /> Estornar
                                            </Button>
                                        )}
                                    </div>
                                ))}
                            </section>
                        )}
                        {deferrals.length > 0 && (
                            <section className="space-y-2">
                                <Separator />
                                <h3 className="text-sm font-semibold">Adiamentos</h3>
                                {deferrals.map((a) => (
                                    <div key={a.id} className="text-sm">
                                        <p className="font-medium">De {formatDateBR(a.previous_due_date)} para {formatDateBR(a.new_due_date)}</p>
                                        <p className="text-caption text-muted-foreground">{a.reason}. Combinado em {formatDateBR(a.created_at)}.</p>
                                    </div>
                                ))}
                            </section>
                        )}
                    </>
                )}

                {podeExcluir && (
                    <Button variant="ghost" className="justify-start gap-2 text-destructive-text hover:text-destructive-text active:scale-95 transition-transform" onClick={() => setConfirmDelete(true)}>
                        <Trash2 className="h-4 w-4" /> Excluir cobrança
                    </Button>
                )}
            </DialogContent>

            {receiving && <ReceivePaymentDialog parcela={parcela} onClose={() => setReceiving(false)} />}
            {postponing && <PostponeDialog parcela={parcela} onClose={() => setPostponing(false)} />}

            <ConfirmDeleteDialog
                open={!!toReverse}
                title="Estornar este recebimento?"
                description={toReverse ? `${formatBRL(toReverse.amount)} recebidos em ${formatDateBR(toReverse.paid_on)} saem do caixa e voltam a ser cobrados nesta parcela.` : ""}
                confirmLabel="Estornar"
                onCancel={() => setToReverse(null)}
                onConfirm={estornar}
            />
            <ConfirmDeleteDialog
                open={confirmDelete}
                title="Excluir esta cobrança?"
                description={`Cobrança avulsa de ${formatBRL(parcela.amount_due)} de ${parcela.client_name}. Ela some das cobranças e não dá para desfazer.`}
                confirmLabel="Excluir cobrança"
                onCancel={() => setConfirmDelete(false)}
                onConfirm={excluir}
            />
        </Dialog>
    );
}
