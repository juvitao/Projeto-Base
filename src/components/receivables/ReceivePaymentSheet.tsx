import { useState, type FormEvent } from "react";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { useToast } from "@/hooks/use-toast";
import { useReceivableActions, type Parcela } from "@/hooks/useReceivables";
import { formatBRL } from "@/lib/financial-utils";
import { getTodayStringInBrazil } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { receivePaymentSchema } from "@/lib/schemas/receivable";
import { primeiraMensagem } from "@/lib/schemas/common";
import { cn } from "@/lib/utils";

const FORMAS = [
    { value: "pix", label: "Pix" },
    { value: "dinheiro", label: "Dinheiro" },
    { value: "debito", label: "Débito" },
    { value: "credito", label: "Crédito" },
];

/** Valores que ela mais recebe picado; só aparecem os menores que o saldo. */
const ATALHOS = [50, 100, 200, 500, 1000];

const chip = (ativo: boolean) =>
    cn(
        "h-11 rounded-full border px-4 text-sm font-medium tabular-nums transition-colors active:scale-[0.97]",
        ativo ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted",
    );

interface Props {
    parcela: Parcela;
    onClose: () => void;
}

/**
 * Recebimento da parcela, em partes: ela escolhe só o que entrou agora (atalho, "Tudo" ou valor digitado)
 * e a forma. O saldo restante continua na parcela. O teto (nunca mais que o saldo) é validado no schema e no banco.
 */
export function ReceivePaymentSheet({ parcela, onClose }: Props) {
    const { toast } = useToast();
    const { receivePayment } = useReceivableActions();
    const [amount, setAmount] = useState<number | null>(null);
    const [method, setMethod] = useState("pix");
    const [paidOn, setPaidOn] = useState(getTodayStringInBrazil);
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const restante = amount != null && amount > 0 ? Math.round((parcela.balance - amount) * 100) / 100 : null;

    const confirmar = async (e: FormEvent) => {
        e.preventDefault();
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
        <FormSheet
            open
            onClose={onClose}
            busy={isSaving}
            onSubmit={confirmar}
            title={`Recebi de ${parcela.client_name}`}
            description={`Falta receber ${formatBRL(parcela.balance)}. Pode receber aos poucos: marque só o que entrou agora.`}
            footer={
                <Button type="submit" disabled={isSaving || !amount}>
                    {isSaving && <Loader2 className="animate-spin" />}
                    {amount ? `Confirmar ${formatBRL(amount)}` : "Escolha o valor"}
                </Button>
            }
        >
            <div className="space-y-2">
                <Label htmlFor="recebi-valor">Quanto entrou agora</Label>
                <div className="flex flex-wrap gap-2">
                    {ATALHOS.filter((v) => v < parcela.balance).map((v) => (
                        <button key={v} type="button" className={chip(amount === v)} onClick={() => setAmount(v)}>
                            {formatBRL(v)}
                        </button>
                    ))}
                    <button type="button" className={chip(amount === parcela.balance)} onClick={() => setAmount(parcela.balance)}>
                        Tudo · {formatBRL(parcela.balance)}
                    </button>
                </div>
                <MoneyInput id="recebi-valor" value={amount} onChange={setAmount} placeholder="Ou digite outro valor" />
                {restante != null && restante > 0 && (
                    <p className="text-sm text-muted-foreground">Depois disso ainda falta {formatBRL(restante)}.</p>
                )}
            </div>
            <div className="space-y-2">
                <Label id="recebi-forma">Como ela pagou</Label>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="recebi-forma">
                    {FORMAS.map((f) => (
                        <button key={f.value} type="button" role="radio" aria-checked={method === f.value} className={chip(method === f.value)} onClick={() => setMethod(f.value)}>
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>
            <div className="space-y-1.5">
                <Label htmlFor="recebi-dia">Quando</Label>
                <Input id="recebi-dia" type="date" value={paidOn} max={getTodayStringInBrazil()} onChange={(e) => setPaidOn(e.target.value)} />
            </div>
            {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
        </FormSheet>
    );
}
