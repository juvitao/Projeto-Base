import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { useToast } from "@/hooks/use-toast";
import { useReceivableActions, type Parcela } from "@/hooks/useReceivables";
import { formatBRL } from "@/lib/financial-utils";
import { getTodayStringInBrazil } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { receivePaymentSchema } from "@/lib/schemas/receivable";
import { primeiraMensagem } from "@/lib/schemas/common";

const FORMAS = [
    { value: "dinheiro", label: "Dinheiro" },
    { value: "pix", label: "Pix" },
    { value: "debito", label: "Débito" },
    { value: "credito", label: "Crédito" },
];

interface Props {
    parcela: Parcela;
    onClose: () => void;
}

/**
 * Recebimento da parcela: vem com o saldo preenchido e aceita valor menor (pagamento parcial).
 * Quem usa só monta este diálogo enquanto ele está aberto, então cada abertura começa limpa.
 */
export function ReceivePaymentDialog({ parcela, onClose }: Props) {
    const { toast } = useToast();
    const { receivePayment } = useReceivableActions();
    const [amount, setAmount] = useState<number | null>(parcela.balance);
    const [method, setMethod] = useState("dinheiro");
    const [paidOn, setPaidOn] = useState(getTodayStringInBrazil);
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const confirmar = async () => {
        const hoje = getTodayStringInBrazil();
        const parsed = receivePaymentSchema(parcela.balance, hoje).safeParse({
            amount: amount ?? undefined,
            payment_method: method,
            paid_on: paidOn,
        });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsSaving(true);
        try {
            await receivePayment({ receivable_id: parcela.id, ...parsed.data });
            const falta = Math.round((parcela.balance - parsed.data.amount) * 100) / 100;
            toast({
                title: falta > 0 ? "Recebimento parcial registrado" : "Parcela quitada",
                description: falta > 0 ? `Entraram ${formatBRL(parsed.data.amount)} no caixa. Falta ${formatBRL(falta)}.` : `Entraram ${formatBRL(parsed.data.amount)} no caixa.`,
            });
            onClose();
        } catch (err) {
            toast({ title: "O recebimento não foi registrado", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog open onOpenChange={(aberto) => !aberto && !isSaving && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>Recebi de {parcela.client_name}</DialogTitle>
                    <DialogDescription>Falta receber {formatBRL(parcela.balance)} nesta parcela. Se ela pagou só uma parte, mude o valor.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="recebi-valor">Quanto ela pagou</Label>
                        <MoneyInput id="recebi-valor" value={amount} onChange={setAmount} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label>Como</Label>
                            <Select value={method} onValueChange={setMethod}>
                                <SelectTrigger aria-label="Forma de pagamento"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {FORMAS.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="recebi-dia">Quando</Label>
                            <Input id="recebi-dia" type="date" value={paidOn} max={getTodayStringInBrazil()} onChange={(e) => setPaidOn(e.target.value)} />
                        </div>
                    </div>
                    {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={isSaving} className="active:scale-95 transition-transform">Voltar</Button>
                    <Button onClick={confirmar} disabled={isSaving} className="gap-1.5 active:scale-95 transition-transform">
                        {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                        Confirmar recebimento
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
