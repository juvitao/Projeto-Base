import { Check } from "lucide-react";
import { diffDays, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import type { Anotacao } from "@/hooks/useNotes";

interface Props {
    note: Anotacao;
    /** Só afazer tem caixa de marcar. */
    onToggle?: (feito: boolean) => void;
    onOpen: () => void;
}

/** Prazo do afazer em palavras, e se já passou. */
function prazo(note: Anotacao): { texto: string; atrasado: boolean } | null {
    if (!note.due_on) return null;
    const dias = diffDays(getTodayStringInBrazil(), note.due_on);
    if (dias === 0) return { texto: "Para hoje", atrasado: false };
    if (dias === 1) return { texto: "Para amanhã", atrasado: false };
    const data = formatDateBR(note.due_on).slice(0, 5);
    return dias < 0 ? { texto: `Era para ${data}`, atrasado: true } : { texto: `Para ${data}`, atrasado: false };
}

/** Uma linha da lista de anotações: caixa de marcar (em afazer) e o texto, que abre a edição. */
export function NoteItem({ note, onToggle, onOpen }: Props) {
    const feito = !!note.done_at;
    const quando = feito ? null : prazo(note);
    const primeiraLinha = note.content.split("\n")[0];

    return (
        <div className="flex items-stretch" data-testid="anotacao">
            {onToggle && (
                <button
                    type="button"
                    role="checkbox"
                    aria-checked={feito}
                    aria-label={feito ? `Desmarcar: ${primeiraLinha}` : `Marcar como feito: ${primeiraLinha}`}
                    onClick={() => onToggle(!feito)}
                    className="group flex h-11 w-11 shrink-0 items-center justify-center self-center transition-transform active:scale-90"
                >
                    <span className={`flex h-5 w-5 items-center justify-center rounded-md border-2 ${feito ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50 group-hover:border-primary"}`}>
                        {feito && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                </button>
            )}
            <button
                type="button"
                onClick={onOpen}
                className={`min-w-0 flex-1 py-3 pr-3 text-left hover:bg-muted/50 active:bg-muted ${onToggle ? "pl-1" : "pl-3"}`}
            >
                <p className={`truncate text-sm font-medium ${feito ? "text-muted-foreground line-through" : ""}`}>{primeiraLinha}</p>
                <p className={`text-caption ${quando?.atrasado ? "text-destructive-text" : "text-muted-foreground"}`}>
                    {feito
                        ? `Feito em ${formatDateBR(note.done_at)}`
                        : quando?.texto ?? `Anotado em ${formatDateBR(note.created_at)}`}
                </p>
            </button>
        </div>
    );
}
