import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { ClientPicker } from "@/components/shared/ClientPicker";
import { useToast } from "@/hooks/use-toast";
import { useReceivableActions } from "@/hooks/useReceivables";
import { traduzErro } from "@/lib/errors";
import { receivableSchema } from "@/lib/schemas/receivable";
import { primeiraMensagem } from "@/lib/schemas/common";
import type { Client } from "@/hooks/useClients";

interface Props {
    open: boolean;
    onClose: () => void;
}

/** Fiado avulso: uma cobrança sem venda no sistema, ligada à cliente pelo cadastro dela. */
export function ReceivableFormDialog({ open, onClose }: Props) {
    const { toast } = useToast();
    const { createLooseReceivables } = useReceivableActions();
    const [client, setClient] = useState<Client | null>(null);
    const [products, setProducts] = useState("");
    const [amountDue, setAmountDue] = useState<number | null>(null);
    const [dueDate, setDueDate] = useState("");
    const [notes, setNotes] = useState("");
    const [formError, setFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (!open) return;
        setClient(null);
        setProducts("");
        setAmountDue(null);
        setDueDate("");
        setNotes("");
        setFormError(null);
    }, [open]);

    const handleSubmit = async () => {
        const parsed = receivableSchema.safeParse({
            client_id: client?.id,
            products: products || null,
            amount_due: amountDue ?? undefined,
            due_date: dueDate,
            notes: notes || null,
        });
        if (!parsed.success || !client) {
            setFormError(parsed.success ? "Escolha a cliente." : primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsSubmitting(true);
        try {
            await createLooseReceivables([{ ...parsed.data, client_name: client.name }]);
            toast({ title: "Fiado registrado" });
            onClose();
        } catch (err) {
            toast({ title: "O fiado não foi registrado", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(v) => !v && !isSubmitting && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Lançar fiado avulso</DialogTitle>
                    <DialogDescription>Para uma cobrança que não veio de uma venda lançada aqui. Ela aparece nas cobranças e na ficha da cliente.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <ClientPicker value={client} onChange={setClient} useExistingLabel="Usar esta cliente" />
                    <div className="space-y-1.5">
                        <Label htmlFor="fiado-produtos">O que ela levou</Label>
                        <Input id="fiado-produtos" placeholder="Ex.: kit de hidratante" value={products} onChange={(e) => setProducts(e.target.value)} maxLength={500} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="fiado-valor">Valor</Label>
                            <MoneyInput id="fiado-valor" value={amountDue} onChange={setAmountDue} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="fiado-vencimento">Vencimento</Label>
                            <Input id="fiado-vencimento" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="fiado-obs">Observação</Label>
                        <Textarea id="fiado-obs" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} className="resize-none" />
                    </div>
                    {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting} className="active:scale-95 transition-transform">Cancelar</Button>
                    <Button onClick={handleSubmit} disabled={isSubmitting} className="gap-1.5 active:scale-95 transition-transform">
                        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                        Registrar fiado
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
