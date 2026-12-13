import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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

const ATALHOS = [7, 15, 30];

interface Props {
    parcela: Parcela;
    onClose: () => void;
}

/**
 * Adiar a cobrança. O banco recebe número de dias, contados de hoje (ou do vencimento
 * atual, se ainda não venceu); a data livre é convertida nessa diferença.
 * Quem usa só monta este diálogo enquanto ele está aberto, então cada abertura começa limpa.
 */
export function PostponeDialog({ parcela, onClose }: Props) {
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

    const confirmar = async () => {
        const parsed = postponeSchema.safeParse({ days: days ?? undefined, reason });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsSaving(true);
        try {
            const combinada = await postpone({ receivable_id: parcela.id, ...parsed.data });
            toast({ title: `Cobrança adiada para ${formatDateBR(combinada)}` });
            onClose();
        } catch (err) {
            toast({ title: "A cobrança não foi adiada", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const pilula = (ativa: boolean) =>
        `h-11 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-transform active:scale-[0.97] ${ativa ? "bg-foreground text-background border-foreground" : "bg-card border-border hover:bg-muted"}`;

    return (
        <Dialog open onOpenChange={(aberto) => !aberto && !isSaving && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>Adiar a cobrança de {parcela.client_name}</DialogTitle>
                    <DialogDescription>
                        Vencimento original: {formatDateBR(parcela.original_due_date)}.
                        {parcela.due_date !== parcela.original_due_date && ` Hoje está combinado para ${formatDateBR(parcela.due_date)}.`}
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Para quando fica">
                        {ATALHOS.map((n) => (
                            <button key={n} type="button" className={pilula(!outraData && days === n)} aria-pressed={!outraData && days === n} onClick={() => { setOutraData(false); setDays(n); }}>
                                {n} dias
                            </button>
                        ))}
                        <button type="button" className={pilula(outraData)} aria-pressed={outraData} onClick={() => { setOutraData(true); setDays(null); }}>
                            Outra data
                        </button>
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
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={isSaving} className="active:scale-95 transition-transform">Voltar</Button>
                    <Button onClick={confirmar} disabled={isSaving} className="gap-1.5 active:scale-95 transition-transform">
                        {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                        {novaData ? `Adiar para ${formatDateBR(novaData).slice(0, 5)}` : "Adiar"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
