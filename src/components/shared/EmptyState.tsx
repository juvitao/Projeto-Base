import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface Props {
    icon: LucideIcon;
    title: string;
    /** Uma frase curta que ensina o próximo passo. */
    text?: string;
    /** Botão do próximo passo, quando houver. */
    action?: ReactNode;
}

/** Estado vazio: diz o que falta e oferece o próximo passo. Vai dentro de um card. */
export function EmptyState({ icon: Icone, title, text, action }: Props) {
    return (
        <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-muted text-muted-foreground">
                <Icone className="size-6" aria-hidden />
            </span>
            <p className="text-section">{title}</p>
            {text && <p className="text-sm text-muted-foreground">{text}</p>}
            {action && <div className="pt-2">{action}</div>}
        </div>
    );
}
