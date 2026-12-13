import { useState, useEffect } from "react";
import { FormSheet } from "@/components/shared/FormSheet";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import {
    PAYMENT_METHODS,
    INCOME_CATEGORIES,
    EXPENSE_CATEGORIES,
    DEFAULT_CARD_FEES,
    calculateNetAmount,
    formatBRL,
} from "@/lib/financial-utils";
import { formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { entrySchema, type EntryFormData } from "@/lib/schemas/entry";
import { primeiraMensagem } from "@/lib/schemas/common";
import type { Database } from "@/integrations/supabase/types";

type FinancialEntry = Database["public"]["Tables"]["vora_financial_entries"]["Row"];

interface Props {
    open: boolean;
    onClose: () => void;
    onSave: (data: EntryFormData) => Promise<void>;
    /** Apaga o lançamento que está sendo editado (depois da confirmação). */
    onDelete: (id: string) => void;
    type: "income" | "expense";
    editData?: FinancialEntry | null;
}

/** Folha de anotar ou alterar um gasto ou uma entrada da loja. Apagar também mora aqui. */
export function EntryFormSheet({ open, onClose, onSave, onDelete, type, editData }: Props) {
    const [confirmarApagar, setConfirmarApagar] = useState(false);
    const nome = type === "income" ? "entrada" : "gasto";
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [amount, setAmount] = useState<number | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [category, setCategory] = useState("");
    const [description, setDescription] = useState("");
    const [paymentMethod, setPaymentMethod] = useState("dinheiro");
    const [entryDate, setEntryDate] = useState(getTodayStringInBrazil);

    const categories = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const feePercent = type === "income" ? (DEFAULT_CARD_FEES[paymentMethod] ?? 0) : 0;
    const numericAmount = amount ?? 0;
    const netAmount = calculateNetAmount(numericAmount, feePercent);

    useEffect(() => {
        setFormError(null);
        if (editData) {
            setAmount(Number(editData.amount));
            setCategory(editData.category);
            setDescription(editData.description ?? "");
            setPaymentMethod(editData.payment_method ?? "dinheiro");
            setEntryDate(editData.entry_date);
        } else {
            setAmount(null);
            setCategory("");
            setDescription("");
            setPaymentMethod("dinheiro");
            setEntryDate(getTodayStringInBrazil());
        }
    }, [editData, open]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const parsed = entrySchema.safeParse({
            type,
            amount: amount ?? undefined,
            category,
            description: description || null,
            payment_method: type === "income" ? paymentMethod : null,
            card_fee_percent: feePercent,
            entry_date: entryDate,
        });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsSubmitting(true);
        try {
            await onSave(parsed.data);
            onClose();
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <FormSheet
            open={open}
            onClose={onClose}
            onSubmit={handleSubmit}
            busy={isSubmitting}
            title={`${editData ? "Alterar" : "Anotar"} ${nome}`}
            footer={
                <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting && <Loader2 className="animate-spin" />}
                    {isSubmitting ? "Salvando..." : `Salvar ${nome}`}
                </Button>
            }
        >

                    {/* Valor */}
                    <div className="space-y-2">
                        <Label>Valor</Label>
                        <MoneyInput value={amount} onChange={setAmount} required />
                    </div>

                    {/* Categoria */}
                    <div className="space-y-2">
                        <Label>Com o que foi</Label>
                        <Select value={category} onValueChange={setCategory}>
                            <SelectTrigger>
                                <SelectValue placeholder="Escolha" />
                            </SelectTrigger>
                            <SelectContent>
                                {categories.map((c) => (
                                    <SelectItem key={c.value} value={c.value}>
                                        {c.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Forma de Pagamento (só para receitas) */}
                    {type === "income" && (
                        <div className="space-y-2">
                            <Label>Como entrou</Label>
                            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {PAYMENT_METHODS.map((p) => (
                                        <SelectItem key={p.value} value={p.value}>
                                            {p.label}
                                            {DEFAULT_CARD_FEES[p.value] > 0 && (
                                                <span className="text-muted-foreground ml-1">
                                                    ({DEFAULT_CARD_FEES[p.value]}%)
                                                </span>
                                            )}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {feePercent > 0 && numericAmount > 0 && (
                                <p className="text-caption text-muted-foreground">
                                    Com a taxa de {feePercent}% do cartão, entram <span className="font-semibold text-foreground tabular-nums">{formatBRL(netAmount)}</span>.
                                </p>
                            )}
                        </div>
                    )}

                    {/* Data */}
                    <div className="space-y-2">
                        <Label>Quando</Label>
                        <Input
                            type="date"
                            value={entryDate}
                            onChange={(e) => setEntryDate(e.target.value)}
                        />
                    </div>

                    {/* Descrição */}
                    <div className="space-y-2">
                        <Label>Observação (opcional)</Label>
                        <Textarea
                            placeholder="Ex.: sacolas, frete, embalagem"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={2}
                        />
                    </div>
                    {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}

                    {editData && (
                        <Button type="button" variant="link" size="sm" className="-ml-2 px-2 text-destructive-text" onClick={() => setConfirmarApagar(true)}>
                            Apagar {type === "income" ? "esta entrada" : "este gasto"}
                        </Button>
                    )}

            <ConfirmDeleteDialog
                open={confirmarApagar}
                title={type === "income" ? "Apagar esta entrada?" : "Apagar este gasto?"}
                description={editData ? `${formatBRL(Number(editData.amount))}, em ${formatDateBR(editData.entry_date)}. Sai do caixa e não dá para desfazer.` : ""}
                onCancel={() => setConfirmarApagar(false)}
                onConfirm={() => {
                    if (editData) onDelete(editData.id);
                    setConfirmarApagar(false);
                    onClose();
                }}
            />
        </FormSheet>
    );
}
