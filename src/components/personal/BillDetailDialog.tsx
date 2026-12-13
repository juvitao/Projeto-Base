import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Pencil, Trash2, Undo2 } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { useToast } from "@/hooks/use-toast";
import { usePersonalBillActions, type ContaPessoal } from "@/hooks/usePersonalBills";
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

/** Detalhe de uma conta pessoal: pagar (com o dia), desfazer o pagamento, editar e apagar. Montar só enquanto aberto. */
export function BillDetailDialog({ bill, onClose, onEdit }: Props) {
    const { toast } = useToast();
    const { payBill, unpayBill, deleteBill } = usePersonalBillActions();
    const [paidOn, setPaidOn] = useState(getTodayStringInBrazil());
    const [formError, setFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [confirmando, setConfirmando] = useState(false);

    const paga = !!bill.paid_at;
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
            <Dialog open onOpenChange={(v) => !v && !isSubmitting && onClose()}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{bill.description}</DialogTitle>
                        <DialogDescription>
                            {categoria}, {mensal ? "repete todo mês" : "não repete"}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="rounded-2xl border p-4 border-border bg-card">
                            <p className="text-3xl font-semibold tabular-nums tracking-tight">{formatBRL(bill.amount)}</p>
                            <p className="text-sm text-muted-foreground">
                                {paga ? `Venceu em ${formatDateBR(bill.due_date)}, paga em ${formatDateBR(bill.paid_at)}` : `Vence em ${formatDateBR(bill.due_date)}`}
                            </p>
                            {bill.notes && <p className="mt-2 whitespace-pre-wrap text-sm">{bill.notes}</p>}
                        </div>

                        {paga ? (
                            <Button variant="outline" onClick={handleUnpay} disabled={isSubmitting} className="w-full gap-1.5 active:scale-95 transition-transform">
                                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
                                Desfazer pagamento
                            </Button>
                        ) : (
                            <div className="space-y-3">
                                <div className="space-y-1.5">
                                    <Label htmlFor="conta-pago-em">Pagou quando</Label>
                                    <Input id="conta-pago-em" type="date" value={paidOn} max={getTodayStringInBrazil()} onChange={(e) => setPaidOn(e.target.value)} />
                                </div>
                                {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
                                <Button onClick={handlePay} disabled={isSubmitting} className="w-full gap-1.5 active:scale-95 transition-transform">
                                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                                    Paguei
                                </Button>
                            </div>
                        )}
                    </div>
                    <DialogFooter className="gap-2 sm:justify-between">
                        <Button
                            variant="ghost"
                            onClick={() => setConfirmando(true)}
                            disabled={isSubmitting}
                            className="gap-1.5 text-destructive-text hover:text-destructive-text active:scale-95 transition-transform"
                        >
                            <Trash2 className="h-4 w-4" /> Apagar
                        </Button>
                        {!paga && (
                            <Button variant="ghost" onClick={onEdit} disabled={isSubmitting} className="gap-1.5 active:scale-95 transition-transform">
                                <Pencil className="h-4 w-4" /> Editar
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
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
