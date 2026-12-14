import { useState, type FormEvent } from "react";
import { FormSheet } from "@/components/shared/FormSheet";
import { FilterPills } from "@/components/shared/FilterPills";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useReceivableActions, type Parcela } from "@/hooks/useReceivables";
import { addDays, diffDays, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { postponeSchema } from "@/lib/schemas/receivable";
import { primeiraMensagem } from "@/lib/schemas/common";

type Prazo = "7" | "10" | "15" | "30" | "outra";

const PRAZOS: { id: Prazo; label: string }[] = [
    { id: "7", label: "7 dias" },
    { id: "10", label: "10 dias" },
    { id: "15", label: "15 dias" },
    { id: "30", label: "30 dias" },
    { id: "outra", label: "Outra data" },
];

interface Props {
    parcela: Parcela;
    onClose: () => void;
}

/**
 * Adiar a cobrança. O banco recebe número de dias, contados de hoje (ou do vencimento
 * atual, se ainda não venceu); a data livre é convertida nessa diferença.
 * Quem usa só monta esta folha enquanto ela está aberta, então cada abertura começa limpa.
 */
export function PostponeSheet({ parcela, onClose }: Props) {
    const { toast } = useToast();
    const { postpone } = useReceivableActions();
    const [days, setDays] = useState<number | null>(7);
    const [outraData, setOutraData] = useState(false);
    const [reason, setReason] = useState("");
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const hoje = getTodayStringInBrazil();
    // Mesma base do banco: o maior entre o vencimento atual e hoje
    const base = parcela.due_date > hoje ? parcela.due_date : hoje;
    const novaData = days != null && days >= 1 ? addDays(base, days) : null;

    const prazo: Prazo = outraData ? "outra" : days === 10 ? "10" : days === 15 ? "15" : days === 30 ? "30" : "7";
    const escolherPrazo = (id: Prazo) => {
        setOutraData(id === "outra");
        setDays(id === "outra" ? null : Number(id));
    };

    const confirmar = async (e: FormEvent) => {
        e.preventDefault();
        const parsed = postponeSchema.safeParse({ days: days ?? undefined, reason });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsSaving(true);
        try {
            const combinada = await postpone({ receivable_id: parcela.id, ...parsed.data });
            toast({ title: `Cobrança reagendada para ${formatDateBR(combinada)}`, description: "Ela sai dos atrasados até essa data." });
            onClose();
        } catch (err) {
            toast({ title: "A cobrança não foi adiada", description: traduzErro(err), variant: "destructive" });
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
            title="Reagendar a cobrança"
            description={
                <>
                    {parcela.client_name}. Vencimento original: {formatDateBR(parcela.original_due_date)}.
                    {parcela.due_date !== parcela.original_due_date && ` Hoje está combinado para ${formatDateBR(parcela.due_date)}.`}
                </>
            }
            footer={
                <Button type="submit" disabled={isSaving}>
                    {isSaving && <Loader2 className="animate-spin" />}
                    {novaData ? `Reagendar para ${formatDateBR(novaData).slice(0, 5)}` : "Reagendar"}
                </Button>
            }
        >
            <div className="space-y-1.5">
                <Label id="adiar-prazo">Para quando fica</Label>
                <FilterPills<Prazo> label="Para quando fica" options={PRAZOS} value={prazo} onChange={escolherPrazo} />
            </div>
            {outraData && (
                <div className="space-y-1.5">
                    <Label htmlFor="adiar-data">Nova data</Label>
                    <Input
                        id="adiar-data"
                        type="date"
                        min={addDays(base, 1)}
                        max={addDays(base, 365)}
                        value={novaData ?? ""}
                        onChange={(e) => setDays(e.target.value ? diffDays(base, e.target.value) : null)}
                    />
                </div>
            )}
            <div className="space-y-1.5">
                <Label htmlFor="adiar-motivo">O que vocês combinaram</Label>
                <Textarea id="adiar-motivo" placeholder="Ex.: ela recebe dia 20" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={200} className="resize-none" />
            </div>
            {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
        </FormSheet>
    );
}
