import { useState, useMemo, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, History, CheckCircle2, Calendar, DollarSign } from "lucide-react";
import { ClientPicker } from "@/components/shared/ClientPicker";
import { useReceivableActions } from "@/hooks/useReceivables";
import type { Client } from "@/hooks/useClients";
import { useToast } from "@/hooks/use-toast";
import { formatBRL } from "@/lib/financial-utils";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { addDays, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { legacyDebtSchema } from "@/lib/schemas/receivable";
import { primeiraMensagem } from "@/lib/schemas/common";

interface Props {
    open: boolean;
    onClose: () => void;
}

interface GeneratedInstallment {
    amount: number;
    dueDate: string;
    vencida: boolean;
}

export function LegacyDebtImportDialog({ open, onClose }: Props) {
    const { createLooseReceivables } = useReceivableActions();
    const { toast } = useToast();
    const [isImporting, setIsImporting] = useState(false);
    const [result, setResult] = useState<number | null>(null);

    // Form
    const [client, setClient] = useState<Client | null>(null);
    const [products, setProducts] = useState("");
    const [totalDebt, setTotalDebt] = useState<number | null>(null);
    const [alreadyPaid, setAlreadyPaid] = useState<number | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [numInstallments, setNumInstallments] = useState("2");
    const [nextDueDate, setNextDueDate] = useState("");
    const [notes, setNotes] = useState("");

    // Reset on open
    useEffect(() => {
        if (open) {
            setClient(null);
            setProducts("");
            setTotalDebt(null);
            setAlreadyPaid(null);
            setFormError(null);
            setNumInstallments("2");
            setNextDueDate("");
            setNotes("");
            setResult(null);
        }
    }, [open]);

    // Generate preview
    const preview = useMemo((): GeneratedInstallment[] => {
        const total = totalDebt ?? 0;
        const paid = alreadyPaid ?? 0;
        const n = parseInt(numInstallments) || 1;
        const remaining = Math.max(0, total - paid);

        if (remaining <= 0 || !nextDueDate || n < 1) return [];

        const perInstallment = Math.round((remaining / n) * 100) / 100;
        const today = getTodayStringInBrazil();
        const installments: GeneratedInstallment[] = [];

        for (let i = 0; i < n; i++) {
            const dateStr = addDays(nextDueDate, i * 30);
            const isLast = i === n - 1;
            const amount = isLast ? remaining - perInstallment * (n - 1) : perInstallment;

            installments.push({
                amount: Math.round(amount * 100) / 100,
                dueDate: dateStr,
                vencida: dateStr < today,
            });
        }

        return installments;
    }, [totalDebt, alreadyPaid, numInstallments, nextDueDate]);

    const remaining = Math.max(0, (totalDebt ?? 0) - (alreadyPaid ?? 0));
    const canSubmit = !!client && remaining > 0 && preview.length > 0;

    const handleImport = async () => {
        if (!canSubmit || !client) return;
        const parsed = legacyDebtSchema.safeParse({
            client_id: client.id,
            products: products || null,
            total_debt: totalDebt ?? undefined,
            already_paid: alreadyPaid ?? 0,
            installments: Number(numInstallments),
            next_due_date: nextDueDate,
            notes: notes || null,
        });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsImporting(true);
        try {
            // Cada parcela nasce em aberto e ligada à cliente; o atraso é calculado pelo banco a partir do vencimento.
            const rows = preview.map((inst) => ({
                client_id: client.id,
                client_name: client.name,
                products: parsed.data.products,
                amount_due: inst.amount,
                due_date: inst.dueDate,
                notes: parsed.data.notes ? `[Migração] ${parsed.data.notes}` : "[Migração] Dívida antiga importada",
            }));
            await createLooseReceivables(rows);

            setResult(rows.length);
            toast({ title: `${rows.length} parcelas importadas para ${client.name}` });
        } catch (err) {
            toast({ title: "A dívida não foi importada", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsImporting(false);
        }
    };

    const handleClose = () => {
        setResult(null);
        onClose();
    };

    return (
        <Dialog open={open} onOpenChange={v => !v && handleClose()}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="text-xl font-semibold tracking-tight flex items-center gap-2">
                        <History className="w-5 h-5 text-primary" /> Importar Dívida Antiga
                    </DialogTitle>
                </DialogHeader>

                {result !== null ? (
                    <div className="py-8 text-center space-y-3">
                        <CheckCircle2 className="w-12 h-12 text-primary mx-auto" />
                        <p className="text-lg font-semibold">{result} parcelas importadas!</p>
                        <p className="text-sm text-muted-foreground">
                            Cliente: {client?.name}. Saldo: {formatBRL(remaining)}
                        </p>
                        <Button onClick={handleClose} className="mt-4">Fechar</Button>
                    </div>
                ) : (
                    <>
                        <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
                            <p className="text-caption text-muted-foreground">
                                Registre uma venda antiga que ainda está sendo paga parcelado. O sistema gera as parcelas automaticamente.
                            </p>

                            <ClientPicker value={client} onChange={setClient} useExistingLabel="Usar esta cliente" />
                            <div className="space-y-1.5">
                                <Label className="text-caption font-semibold ">Produtos</Label>
                                <Input
                                    placeholder="Ex: Kit Natura, Hidratante..."
                                    value={products}
                                    onChange={e => setProducts(e.target.value)}
                                />
                            </div>

                            {/* Values */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label className="text-caption font-semibold ">Valor Total da Dívida (R$) *</Label>
                                    <MoneyInput value={totalDebt} onChange={setTotalDebt} placeholder="300,00" />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-caption font-semibold ">Já Pago (R$)</Label>
                                    <MoneyInput value={alreadyPaid} onChange={setAlreadyPaid} placeholder="100,00" />
                                </div>
                            </div>

                            {remaining > 0 && (
                                <div className="text-caption font-semibold text-primary bg-primary-soft border border-primary/20 rounded-lg px-3 py-2 flex items-center gap-2">
                                    <DollarSign className="w-3.5 h-3.5" />
                                    Saldo restante: {formatBRL(remaining)}
                                </div>
                            )}

                            {/* Installments */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label className="text-caption font-semibold ">Parcelas Restantes *</Label>
                                    <Input
                                        type="number"
                                        min="1"
                                        max="24"
                                        value={numInstallments}
                                        onChange={e => setNumInstallments(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-caption font-semibold ">Próximo Vencimento *</Label>
                                    <Input
                                        type="date"
                                        value={nextDueDate}
                                        onChange={e => setNextDueDate(e.target.value)}
                                    />
                                </div>
                            </div>

                            {/* Notes */}
                            <div className="space-y-1.5">
                                <Label className="text-caption font-semibold ">Observações</Label>
                                <Textarea
                                    placeholder="Ex: Venda feita em janeiro, faltam 4 parcelas..."
                                    value={notes}
                                    onChange={e => setNotes(e.target.value)}
                                    rows={2}
                                />
                            </div>

                            {/* Preview */}
                            {preview.length > 0 && (
                                <div className="border rounded-2xl overflow-hidden border-border bg-card">
                                    <div className="bg-muted/50 px-3 py-2 border-b">
                                        <p className="text-caption font-semibold r text-muted-foreground flex items-center gap-2">
                                            <Calendar className="w-3.5 h-3.5" />
                                            Parcelas que serão criadas
                                        </p>
                                    </div>
                                    <div className="divide-y">
                                        {preview.map((inst, i) => (
                                            <div key={i} className="flex items-center justify-between px-3 py-2 text-caption">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono text-muted-foreground w-5">{i + 1}.</span>
                                                    <span>{formatDateBR(inst.dueDate)}</span>
                                                    {inst.vencida && (
                                                        <span className="text-caption font-semibold text-destructive-text bg-destructive-soft px-2 py-0.5 rounded-full">
                                                            VENCIDA
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="font-semibold">{formatBRL(inst.amount)}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
                        </div>

                        <DialogFooter>
                            <Button variant="outline" onClick={handleClose} disabled={isImporting}>
                                Cancelar
                            </Button>
                            <Button onClick={handleImport} disabled={isImporting || !canSubmit} className="gap-1.5">
                                {isImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <History className="h-4 w-4" />}
                                Importar {preview.length} parcela{preview.length !== 1 ? "s" : ""}
                            </Button>
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
