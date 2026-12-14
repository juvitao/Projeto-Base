import { useState, type FormEvent } from "react";
import { FormSheet } from "@/components/shared/FormSheet";
import { FilterPills } from "@/components/shared/FilterPills";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Minus, Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useReceivableActions, type Parcela } from "@/hooks/useReceivables";
import { formatBRL } from "@/lib/financial-utils";
import { addDays, diffDays, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { postponeSchema, reparcelSchema } from "@/lib/schemas/receivable";
import { primeiraMensagem } from "@/lib/schemas/common";

type Prazo = "7" | "10" | "15" | "30" | "outra";
type Modo = "data" | "parcelas";

const PRAZOS: { id: Prazo; label: string }[] = [
    { id: "7", label: "7 dias" },
    { id: "10", label: "10 dias" },
    { id: "15", label: "15 dias" },
    { id: "30", label: "30 dias" },
    { id: "outra", label: "Outra data" },
];

const MODOS: { id: Modo; label: string }[] = [
    { id: "data", label: "Só mudar a data" },
    { id: "parcelas", label: "Reparcelar" },
];

interface Props {
    /** A cobrança que vai ser reagendada (a que vence primeiro). */
    parcela: Parcela;
    /** Tudo que está em aberto e entra num reparcelamento. Sem isso, só a própria parcela. */
    emAberto?: Parcela[];
    onClose: () => void;
}

/** Mesmo dia do mês, N meses depois (o banco usa a mesma regra para gravar). */
function somarMeses(dia: string, meses: number): string {
    const [a, m, d] = dia.split("-").map(Number);
    const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
    const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
    alvo.setUTCDate(Math.min(d, ultimo));
    return alvo.toISOString().slice(0, 10);
}

/**
 * Reagendar a cobrança: mudar só a data, ou reparcelar o saldo em parcelas mensais.
 * No reparcelamento, reagendar uma parcela depois empurra as seguintes junto (regra do banco).
 */
export function PostponeSheet({ parcela, emAberto, onClose }: Props) {
    const { toast } = useToast();
    const { postpone, reparcel } = useReceivableActions();
    const abertas = emAberto && emAberto.length > 0 ? emAberto : [parcela];
    const saldo = Math.round(abertas.reduce((s, p) => s + p.balance, 0) * 100) / 100;

    const [modo, setModo] = useState<Modo>("data");
    const [days, setDays] = useState<number | null>(7);
    const [outraData, setOutraData] = useState(false);
    const [vezes, setVezes] = useState(2);
    const hoje = getTodayStringInBrazil();
    const [primeiro, setPrimeiro] = useState(() => addDays(hoje, 30));
    const [reason, setReason] = useState("");
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // Mesma base do banco: o maior entre o vencimento atual e hoje
    const base = parcela.due_date > hoje ? parcela.due_date : hoje;
    const novaData = days != null && days >= 1 ? addDays(base, days) : null;

    const prazo: Prazo = outraData ? "outra" : days === 10 ? "10" : days === 15 ? "15" : days === 30 ? "30" : "7";
    const escolherPrazo = (id: Prazo) => {
        setOutraData(id === "outra");
        setDays(id === "outra" ? null : Number(id));
    };

    const cada = Math.floor((saldo / vezes) * 100) / 100;
    const ultima = Math.round((saldo - cada * (vezes - 1)) * 100) / 100;

    const confirmar = async (e: FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            if (modo === "data") {
                const parsed = postponeSchema.safeParse({ days: days ?? undefined, reason });
                if (!parsed.success) { setFormError(primeiraMensagem(parsed.error)); return; }
                const combinada = await postpone({ receivable_id: parcela.id, ...parsed.data });
                toast({ title: `Cobrança reagendada para ${formatDateBR(combinada)}`, description: "Ela sai dos atrasados até essa data." });
            } else {
                const parsed = reparcelSchema(hoje).safeParse({ parcelas: vezes, primeiro_vencimento: primeiro, reason });
                if (!parsed.success) { setFormError(primeiraMensagem(parsed.error)); return; }
                await reparcel({ receivable_ids: abertas.map((p) => p.id), ...parsed.data });
                toast({ title: `Reparcelado em ${vezes}x`, description: `A primeira de ${formatBRL(cada)} vence em ${formatDateBR(primeiro)}. Uma por mês.` });
            }
            setFormError(null);
            onClose();
        } catch (err) {
            toast({ title: modo === "data" ? "A cobrança não foi reagendada" : "Não deu para reparcelar", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const rotuloDoBotao = modo === "data"
        ? (novaData ? `Reagendar para ${formatDateBR(novaData).slice(0, 5)}` : "Reagendar")
        : `Reparcelar em ${vezes}x de ${formatBRL(cada)}`;

    return (
        <FormSheet
            open
            onClose={onClose}
            busy={isSaving}
            onSubmit={confirmar}
            title="Reagendar a cobrança"
            description={
                modo === "data" ? (
                    <>
                        {parcela.client_name}. Vencimento original: {formatDateBR(parcela.original_due_date)}.
                        {parcela.due_date !== parcela.original_due_date && ` Hoje está combinado para ${formatDateBR(parcela.due_date)}.`}
                    </>
                ) : (
                    <>
                        {parcela.client_name} deve {formatBRL(saldo)}
                        {abertas.length > 1 ? `, somando ${abertas.length} cobranças. Tudo vira um parcelamento só.` : "."}
                    </>
                )
            }
            footer={
                <Button type="submit" disabled={isSaving}>
                    {isSaving && <Loader2 className="animate-spin" />}
                    {rotuloDoBotao}
                </Button>
            }
        >
            <FilterPills<Modo> label="Como reagendar" options={MODOS} value={modo} onChange={(m) => { setModo(m); setFormError(null); }} />

            {modo === "data" ? (
                <>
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
                </>
            ) : (
                <div className="space-y-4 rounded-lg border border-border bg-card p-3">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <p className="text-sm font-medium">Em quantas vezes</p>
                            <p data-testid="valor-do-reparcelamento" className="text-sm text-primary tabular-nums">
                                {vezes}x de {formatBRL(cada)}{ultima !== cada && ` (última ${formatBRL(ultima)})`}
                            </p>
                        </div>
                        <div role="group" aria-label="Em quantas vezes" className="flex items-center gap-1">
                            <Button type="button" variant="outline" size="icon" aria-label="Diminuir" disabled={vezes <= 1} onClick={() => setVezes(vezes - 1)}><Minus /></Button>
                            <span aria-live="polite" className="w-10 text-center text-base font-semibold tabular-nums">{vezes}</span>
                            <Button type="button" variant="outline" size="icon" aria-label="Aumentar" disabled={vezes >= 24} onClick={() => setVezes(vezes + 1)}><Plus /></Button>
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="reparcelar-data">Primeira parcela</Label>
                        <Input id="reparcelar-data" type="date" min={hoje} max={addDays(hoje, 365)} value={primeiro} onChange={(e) => setPrimeiro(e.target.value)} />
                    </div>
                    {primeiro && (
                        <p className="text-sm text-muted-foreground">
                            Uma por mês: {formatDateBR(primeiro).slice(0, 5)}
                            {vezes > 1 && `, ${formatDateBR(somarMeses(primeiro, 1)).slice(0, 5)}`}
                            {vezes > 2 && ` ... até ${formatDateBR(somarMeses(primeiro, vezes - 1))}`}.
                            {" "}Só a parcela do mês aparece para cobrar. Se reagendar uma, as seguintes andam junto.
                        </p>
                    )}
                </div>
            )}

            <div className="space-y-1.5">
                <Label htmlFor="adiar-motivo">O que vocês combinaram</Label>
                <Textarea id="adiar-motivo" placeholder={modo === "data" ? "Ex.: ela recebe dia 20" : "Ex.: combinamos 10x de 500 no Pix"} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={200} className="resize-none" />
            </div>
            {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
        </FormSheet>
    );
}
