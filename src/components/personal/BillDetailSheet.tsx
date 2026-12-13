import { useState } from "react";
import { FormSheet } from "@/components/shared/FormSheet";
import { StatusTag } from "@/components/shared/StatusTag";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertCircle, Check, Loader2, Pencil, Trash2, Undo2 } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { useToast } from "@/hooks/use-toast";
import { situacaoDaConta, usePersonalBillActions, type ContaPessoal } from "@/hooks/usePersonalBills";
import { traduzErro } from "@/lib/errors";
import { formatBRL } from "@/lib/financial-utils";
import { formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { billPaymentSchema, CATEGORIAS_DE_CONTA } from "@/lib/schemas/personalBill";
import { primeiraMensagem } from "@/lib/schemas/common";

interface Props {
    bill: ContaPessoal;
    onClose: () => void;
    onEdit: () => void;
}

/** Folha de uma conta pessoal: pagar (com o dia), desfazer o pagamento, editar e apagar. Montar só enquanto aberta. */
export function BillDetailSheet({ bill, onClose, onEdit }: Props) {
    const { toast } = useToast();
    const { payBill, unpayBill, deleteBill } = usePersonalBillActions();
    const hoje = getTodayStringInBrazil();
    const [paidOn, setPaidOn] = useState(hoje);
    const [formError, setFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [confirmando, setConfirmando] = useState(false);

    const paga = !!bill.paid_at;
    const atrasada = situacaoDaConta(bill, hoje) === "atrasada";
    const mensal = bill.recurrence === "mensal";
    const categoria = CATEGORIAS_DE_CONTA.find((c) => c.value === bill.category)?.label ?? bill.category;

    /** Roda uma escrita, avisa o resultado e fecha quando dá certo. */
    const executar = async (acao: () => Promise<string>, falha: string) => {
        setIsSubmitting(true);
        try {
            toast({ title: await acao() });
            onClose();
        } catch (err) {
            toast({ title: falha, description: traduzErro(err), variant: "destructive" });
            setIsSubmitting(false);
        }
    };

    const handlePay = () => {
        const parsed = billPaymentSchema.safeParse({ paid_on: paidOn });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        executar(async () => {
            const { criouProxima } = await payBill(bill.id, parsed.data.paid_on);
            return criouProxima ? "Conta paga. A do mês que vem já está na lista." : "Conta paga";
        }, "O pagamento não foi registrado");
    };

    const handleUnpay = () =>
        executar(async () => {
            await unpayBill(bill.id);
            return "Pagamento desfeito";
        }, "O pagamento não foi desfeito");

    const handleDelete = () => {
        setConfirmando(false);
        executar(async () => {
            await deleteBill(bill.id);
            return "Conta apagada";
        }, "A conta não foi apagada");
    };

    return (
        <>
            <FormSheet
                open
                onClose={onClose}
                title={bill.description}
                description={`${categoria}, ${mensal ? "repete todo mês" : "não repete"}`}
                busy={isSubmitting}
                footer={paga ? (
                    <Button variant="outline" onClick={handleUnpay} disabled={isSubmitting}>
                        {isSubmitting ? <Loader2 className="animate-spin" /> : <Undo2 />}
                        Desfazer pagamento
                    </Button>
                ) : (
                    <Button onClick={handlePay} disabled={isSubmitting}>
                        {isSubmitting ? <Loader2 className="animate-spin" /> : <Check />}
                        Paguei
                    </Button>
                )}
            >
                <div className="space-y-1 rounded-2xl border border-border bg-card p-4">
                    <div className="flex items-center justify-between gap-3">
                        <p className="text-hero tabular-nums">{formatBRL(bill.amount)}</p>
                        {paga ? <StatusTag tone="resolvido" icon={Check}>Paga</StatusTag> : atrasada && <StatusTag tone="perigo" icon={AlertCircle}>Atrasada</StatusTag>}
                    </div>
                    <p className="text-sm text-muted-foreground">
                        {paga ? `Venceu em ${formatDateBR(bill.due_date)}, paga em ${formatDateBR(bill.paid_at)}` : `${atrasada ? "Venceu" : "Vence"} em ${formatDateBR(bill.due_date)}`}
                    </p>
                    {bill.notes && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">Observação: {bill.notes}</p>}
                </div>

                {!paga && (
                    <div className="space-y-2">
                        <Label htmlFor="conta-pago-em">Pagou quando</Label>
                        <Input id="conta-pago-em" type="date" value={paidOn} max={hoje} onChange={(e) => setPaidOn(e.target.value)} />
                    </div>
                )}
                {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}

                <div className="flex flex-wrap items-center justify-between gap-2">
                    {!paga && (
                        <Button variant="link" size="sm" className="-ml-2 px-2" onClick={onEdit} disabled={isSubmitting}>
                            <Pencil /> Editar
                        </Button>
                    )}
                    <Button variant="link" size="sm" className="-ml-2 px-2 text-destructive-text" onClick={() => setConfirmando(true)} disabled={isSubmitting}>
                        <Trash2 /> Apagar esta conta
                    </Button>
                </div>
            </FormSheet>
            <ConfirmDeleteDialog
                open={confirmando}
                title="Apagar esta conta?"
                description={
                    mensal && !paga
                        ? "Ela some de vez e para de se repetir: a do mês que vem não vai aparecer."
                        : "Ela some de vez. Não dá para desfazer."
                }
                confirmLabel="Apagar"
                onConfirm={handleDelete}
                onCancel={() => setConfirmando(false)}
            />
        </>
    );
}
