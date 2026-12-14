import { useState } from "react";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { CalendarClock, HandCoins, Trash2, Undo2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { prazoDaParcela, tituloDaParcela, useReceivableActions, useReceivableHistory, useReceivables, type RecebimentoDaParcela } from "@/hooks/useReceivables";
import { formatBRL, getPaymentLabel } from "@/lib/financial-utils";
import { formatDateBR } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { mensagemDaParcela, relatorioDeCobranca } from "@/lib/whatsapp";
import { useClientHistory } from "@/hooks/useClients";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { LoadError } from "@/components/shared/LoadError";
import { WhatsAppChargeButton } from "@/components/shared/WhatsAppChargeButton";
import { ReceivableTag } from "@/components/receivables/ReceivableTag";
import { ReceivePaymentSheet } from "@/components/receivables/ReceivePaymentSheet";
import { PostponeSheet } from "@/components/receivables/PostponeSheet";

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
    const { sales: vendasDaCliente } = useClientHistory(parcela?.client_id ?? null);
    const { payments, deferrals, isLoading, error, refetch } = useReceivableHistory(parcela?.id ?? null);
    const { reversePayment, deleteLooseReceivable, isReversing } = useReceivableActions();
    const [receiving, setReceiving] = useState(false);
    const [postponing, setPostponing] = useState(false);
    const [toReverse, setToReverse] = useState<RecebimentoDaParcela | null>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);
    // A marca [planilha:ID] é interna (evita importar duas vezes); não aparece para a Renata.
    const observacao = parcela?.notes?.replace(/\s*\[planilha:[^\]]*\]/g, "").trim();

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
        <>
            <FormSheet
                open
                onClose={onClose}
                title={parcela.client_name || "Sem cliente"}
                description={tituloDaParcela(parcela)}
                footer={aberta ? (
                    <>
                        <Button onClick={() => setReceiving(true)}>
                            <HandCoins /> Recebi
                        </Button>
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
                        <WhatsAppChargeButton
                            telefone={parcela.client_phone}
                            rotulo="Enviar relatório da compra"
                            mensagem={relatorioDeCobranca(
                                parcela.client_name,
                                vendasDaCliente,
                                receivables.filter((r) => (parcela.client_id ? r.client_id === parcela.client_id : r.id === parcela.id)),
                            )}
                            size="default"
                            className="w-full"
                        />
                        <Button variant="outline" onClick={() => setPostponing(true)}>
                            <CalendarClock /> Reagendar
                        </Button>
                    </>
                ) : undefined}
            >
                <div className="space-y-1 rounded-2xl border border-border bg-card p-4">
                    <div className="flex items-center justify-between gap-3">
                        <p className="text-hero tabular-nums">{formatBRL(aberta ? parcela.balance : parcela.amount_due)}</p>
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
                    {observacao && <p className="break-words text-sm text-muted-foreground">Observação: {observacao}</p>}
                </div>

                {parcela.products && (
                    <details className="group rounded-2xl border border-border bg-card px-4 py-3">
                        <summary className="cursor-pointer list-none text-sm font-medium hover:text-foreground/80">
                            <span className="group-open:hidden">Ver produtos</span>
                            <span className="hidden group-open:inline">Esconder produtos</span>
                        </summary>
                        <p className="mt-2 break-words text-sm leading-relaxed text-muted-foreground">{parcela.products}</p>
                    </details>
                )}

                {isLoading ? (
                    <SectionCard title="O que já aconteceu" className="h-auto"><ListSkeleton /></SectionCard>
                ) : error ? (
                    <LoadError what="o histórico da parcela" message={error} onRetry={() => refetch()} />
                ) : (
                    <>
                        {payments.length > 0 && (
                            <SectionCard title="O que já entrou" className="h-auto">
                                {payments.map((r) => (
                                    <div key={r.id} className="flex min-h-16 items-center justify-between gap-3 px-4 py-2">
                                        <div className="min-w-0">
                                            <p className="text-base font-medium tabular-nums">{formatBRL(r.amount)}</p>
                                            <p className="text-sm text-muted-foreground">{formatDateBR(r.paid_on)}, {getPaymentLabel(r.payment_method)}</p>
                                        </div>
                                        {parcela.status !== "cancelled" && (
                                            <Button variant="link" size="sm" className="-mr-2 px-2 text-destructive-text" onClick={() => setToReverse(r)} disabled={isReversing}>
                                                <Undo2 /> Estornar
                                            </Button>
                                        )}
                                    </div>
                                ))}
                            </SectionCard>
                        )}
                        {deferrals.length > 0 && (
                            <SectionCard title="Adiamentos" className="h-auto">
                                {deferrals.map((a) => (
                                    <ListRow
                                        key={a.id}
                                        title={`De ${formatDateBR(a.previous_due_date)} para ${formatDateBR(a.new_due_date)}`}
                                        subtitle={`${a.reason}. Combinado em ${formatDateBR(a.created_at)}.`}
                                    />
                                ))}
                            </SectionCard>
                        )}
                    </>
                )}

                {podeExcluir && (
                    <div>
                        <Button variant="link" size="sm" className="px-2 text-destructive-text" onClick={() => setConfirmDelete(true)}>
                            <Trash2 /> Excluir cobrança
                        </Button>
                    </div>
                )}
            </FormSheet>

            {receiving && <ReceivePaymentSheet parcela={parcela} onClose={() => setReceiving(false)} />}
            {postponing && <PostponeSheet parcela={parcela} onClose={() => setPostponing(false)} />}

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
        </>
    );
}
