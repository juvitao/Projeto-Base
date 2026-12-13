import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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

/** Cadastro e edição de conta pessoal. Montar só enquanto aberto: o estado nasce da conta recebida. */
export function BillFormDialog({ bill, onClose }: Props) {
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

    const handleSubmit = async () => {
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
        <Dialog open onOpenChange={(v) => !v && !isSubmitting && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{bill ? "Editar conta" : "Nova conta"}</DialogTitle>
                    <DialogDescription>Conta pessoal. Não entra no dinheiro da loja.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="conta-descricao">O que é</Label>
                        <Input id="conta-descricao" placeholder="Luz, cartão, aluguel" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="conta-valor">Valor</Label>
                            <MoneyInput id="conta-valor" value={amount} onChange={setAmount} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="conta-vencimento">Vence em</Label>
                            <Input id="conta-vencimento" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                        </div>
                    </div>
                    <div className="space-y-1">
                        <div className="flex items-center gap-3">
                            <Switch id="conta-mensal" checked={mensal} onCheckedChange={setMensal} />
                            <Label htmlFor="conta-mensal">Repete todo mês</Label>
                        </div>
                        {mensal && (
                            <p className="text-caption text-muted-foreground">Quando você marcar esta como paga, a do mês seguinte aparece sozinha, no mesmo dia.</p>
                        )}
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={maisOpcoes}
                        onClick={() => setMaisOpcoes(!maisOpcoes)}
                        className="-ml-2 gap-1.5 active:scale-95 transition-transform"
                    >
                        <ChevronDown className={`h-4 w-4 transition-transform ${maisOpcoes ? "rotate-180" : ""}`} />
                        Mais opções
                    </Button>
                    {maisOpcoes && (
                        <>
                            <div className="space-y-1.5">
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
                            <div className="space-y-1.5">
                                <Label htmlFor="conta-obs">Observação</Label>
                                <Textarea id="conta-obs" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} className="resize-none" />
                            </div>
                        </>
                    )}
                    {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting} className="active:scale-95 transition-transform">Cancelar</Button>
                    <Button onClick={handleSubmit} disabled={isSubmitting} className="gap-1.5 active:scale-95 transition-transform">
                        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                        Salvar conta
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
