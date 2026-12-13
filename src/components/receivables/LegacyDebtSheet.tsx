import { useState, useMemo, useEffect, type FormEvent } from "react";
import { FormSheet } from "@/components/shared/FormSheet";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import { StatusTag } from "@/components/shared/StatusTag";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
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

/** Dívida de antes do sistema: vira parcelas avulsas em aberto, ligadas à cliente. */
export function LegacyDebtSheet({ open, onClose }: Props) {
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

    const handleImport = async (e: FormEvent) => {
        e.preventDefault();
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
            toast({ title: rows.length === 1 ? `1 parcela lançada para ${client.name}` : `${rows.length} parcelas lançadas para ${client.name}` });
        } catch (err) {
            toast({ title: "A dívida não foi lançada", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsImporting(false);
        }
    };

    const handleClose = () => {
        setResult(null);
        onClose();
    };

    if (result !== null) {
        return (
            <FormSheet
                open={open}
                onClose={handleClose}
                title="Dívida lançada"
                footer={<Button onClick={handleClose}>Fechar</Button>}
            >
                <SectionCard title={client?.name ?? "Cliente"} className="h-auto">
                    <ListRow leading={<CheckCircle2 aria-hidden />} title={result === 1 ? "1 parcela criada" : `${result} parcelas criadas`} subtitle="Já aparecem nas cobranças e na ficha dela" value={formatBRL(remaining)} />
                </SectionCard>
            </FormSheet>
        );
    }

    return (
        <FormSheet
            open={open}
            onClose={handleClose}
            busy={isImporting}
            onSubmit={handleImport}
            title="Lançar dívida antiga"
            description="Para uma venda de antes do sistema que ela ainda está pagando. As parcelas que faltam são criadas sozinhas, uma a cada 30 dias."
            footer={
                <Button type="submit" disabled={isImporting || !canSubmit}>
                    {isImporting && <Loader2 className="animate-spin" />}
                    {preview.length === 0 ? "Lançar dívida" : preview.length === 1 ? "Lançar 1 parcela" : `Lançar ${preview.length} parcelas`}
                </Button>
            }
        >
            <ClientPicker value={client} onChange={setClient} useExistingLabel="Usar esta cliente" />
            <div className="space-y-1.5">
                <Label htmlFor="antiga-produtos">O que ela levou (opcional)</Label>
                <Input id="antiga-produtos" placeholder="Ex.: kit de hidratante" value={products} onChange={(e) => setProducts(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                    <Label htmlFor="antiga-total">Valor total da dívida</Label>
                    <MoneyInput id="antiga-total" value={totalDebt} onChange={setTotalDebt} />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="antiga-pago">Quanto ela já pagou</Label>
                    <MoneyInput id="antiga-pago" value={alreadyPaid} onChange={setAlreadyPaid} />
                </div>
            </div>
            {remaining > 0 && <p className="text-sm text-muted-foreground tabular-nums">Falta receber {formatBRL(remaining)}.</p>}
            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                    <Label htmlFor="antiga-parcelas">Parcelas que faltam</Label>
                    <Input id="antiga-parcelas" type="number" inputMode="numeric" min="1" max="24" value={numInstallments} onChange={(e) => setNumInstallments(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="antiga-vencimento">Próximo vencimento</Label>
                    <Input id="antiga-vencimento" type="date" value={nextDueDate} onChange={(e) => setNextDueDate(e.target.value)} />
                </div>
            </div>
            <div className="space-y-1.5">
                <Label htmlFor="antiga-obs">Observação (opcional)</Label>
                <Textarea id="antiga-obs" placeholder="Ex.: venda de janeiro" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="resize-none" />
            </div>
            {preview.length > 0 && (
                <SectionCard title="Parcelas que serão criadas" className="h-auto">
                    {preview.map((inst, i) => (
                        <ListRow
                            key={inst.dueDate}
                            title={`Parcela ${i + 1}`}
                            subtitle={`Vence ${formatDateBR(inst.dueDate)}`}
                            value={formatBRL(inst.amount)}
                            tag={inst.vencida ? <StatusTag tone="perigo" icon={AlertCircle}>Já venceu</StatusTag> : undefined}
                        />
                    ))}
                </SectionCard>
            )}
            {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
        </FormSheet>
    );
}
