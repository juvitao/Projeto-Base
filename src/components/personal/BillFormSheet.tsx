import { useState, type FormEvent } from "react";
import { FormSheet } from "@/components/shared/FormSheet";
import { SwitchField } from "@/components/shared/SwitchField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronDown, Loader2 } from "lucide-react";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { useToast } from "@/hooks/use-toast";
import { usePersonalBillActions, type ContaPessoal } from "@/hooks/usePersonalBills";
import { traduzErro } from "@/lib/errors";
import { CATEGORIAS_DE_CONTA, personalBillSchema } from "@/lib/schemas/personalBill";
import { primeiraMensagem } from "@/lib/schemas/common";

interface Props {
    /** Conta a editar; sem ela, o formulário cadastra uma nova. */
    bill?: ContaPessoal;
    onClose: () => void;
}

/** Folha de cadastro e edição de conta pessoal. Montar só enquanto aberta: o estado nasce da conta recebida. */
export function BillFormSheet({ bill, onClose }: Props) {
    const { toast } = useToast();
    const { saveBill } = usePersonalBillActions();
    const [description, setDescription] = useState(bill?.description ?? "");
    const [amount, setAmount] = useState<number | null>(bill?.amount ?? null);
    const [dueDate, setDueDate] = useState(bill?.due_date ?? "");
    const [mensal, setMensal] = useState(bill?.recurrence === "mensal");
    const [category, setCategory] = useState(bill?.category ?? "outros");
    const [notes, setNotes] = useState(bill?.notes ?? "");
    const [maisOpcoes, setMaisOpcoes] = useState(!!bill && (bill.category !== "outros" || !!bill.notes));
    const [formError, setFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const parsed = personalBillSchema.safeParse({
            description,
            amount: amount ?? undefined,
            due_date: dueDate,
            category,
            recurrence: mensal ? "mensal" : "nenhuma",
            notes: notes.trim() || null,
        });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsSubmitting(true);
        try {
            await saveBill(parsed.data, bill?.id);
            toast({ title: bill ? "Conta alterada" : "Conta salva" });
            onClose();
        } catch (err) {
            toast({ title: "A conta não foi salva", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <FormSheet
            open
            onClose={onClose}
            title={bill ? "Editar conta" : "Nova conta"}
            description="Conta pessoal. Não entra no dinheiro da loja."
            onSubmit={handleSubmit}
            busy={isSubmitting}
            footer={
                <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting && <Loader2 className="animate-spin" />}
                    Salvar conta
                </Button>
            }
        >
            <div className="space-y-2">
                <Label htmlFor="conta-descricao">O que é</Label>
                <Input id="conta-descricao" placeholder="Luz, cartão, aluguel" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="conta-valor">Valor</Label>
                <MoneyInput id="conta-valor" value={amount} onChange={setAmount} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="conta-vencimento">Vence em</Label>
                <Input id="conta-vencimento" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <SwitchField
                id="conta-mensal"
                title="Repete todo mês"
                text={mensal ? "Quando você marcar esta como paga, a do mês seguinte aparece sozinha, no mesmo dia." : undefined}
                checked={mensal}
                onCheckedChange={setMensal}
            />
            <Button type="button" variant="ghost" size="sm" aria-expanded={maisOpcoes} onClick={() => setMaisOpcoes(!maisOpcoes)} className="-ml-4">
                <ChevronDown className={`transition-transform ${maisOpcoes ? "rotate-180" : ""}`} />
                Mais opções
            </Button>
            {maisOpcoes && (
                <>
                    <div className="space-y-2">
                        <Label htmlFor="conta-categoria">Categoria</Label>
                        <Select value={category} onValueChange={setCategory}>
                            <SelectTrigger id="conta-categoria"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {CATEGORIAS_DE_CONTA.map((c) => (
                                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="conta-obs">Observação</Label>
                        <Textarea id="conta-obs" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} className="resize-none" />
                    </div>
                </>
            )}
            {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
        </FormSheet>
    );
}
