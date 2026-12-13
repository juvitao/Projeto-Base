import { Check, ChevronRight } from "lucide-react";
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

/** Linha de anotação, no desenho da ListRow: caixa de marcar de 44 px (em afazer) e o texto, que abre a folha de edição. */
export function NoteItem({ note, onToggle, onOpen }: Props) {
    const feito = !!note.done_at;
    const quando = feito ? null : prazo(note);
    const primeiraLinha = note.content.split("\n")[0];

    return (
        <div className="flex min-h-16 items-stretch" data-testid="anotacao">
            {onToggle && (
                <button
                    type="button"
                    role="checkbox"
                    aria-checked={feito}
                    aria-label={feito ? `Desmarcar: ${primeiraLinha}` : `Marcar como feito: ${primeiraLinha}`}
                    onClick={() => onToggle(!feito)}
                    className="group ml-1.5 grid size-11 shrink-0 place-items-center self-center rounded-full transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <span className={`grid size-6 place-items-center rounded-md border-2 transition-colors ${feito ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50 group-hover:border-primary"}`}>
                        {feito && <Check className="size-4" strokeWidth={3} aria-hidden />}
                    </span>
                </button>
            )}
            <button
                type="button"
                onClick={onOpen}
                className={`flex min-w-0 flex-1 items-center gap-3 py-2 pr-4 text-left transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${onToggle ? "pl-1.5" : "pl-4"}`}
            >
                <span className="min-w-0 flex-1">
                    <span className={`line-clamp-2 break-words text-base font-medium ${feito ? "text-muted-foreground line-through" : ""}`}>{primeiraLinha}</span>
                    <span className={`block text-sm ${quando?.atrasado ? "text-destructive-text" : "text-muted-foreground"}`}>
                        {feito
                            ? `Feito em ${formatDateBR(note.done_at)}`
                            : quando?.texto ?? `Anotado em ${formatDateBR(note.created_at)}`}
                    </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </button>
        </div>
    );
}
