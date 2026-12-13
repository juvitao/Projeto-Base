import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface Props {
    icon: LucideIcon;
    title: string;
    /** Uma frase curta que ensina o próximo passo. */
    text?: string;
    /** Botão do próximo passo, quando ele não for o botão principal da tela (esse já está no cabeçalho). */
    action?: ReactNode;
}

/** Estado vazio compacto: uma linha com ícone, frase e o próximo passo. Vai dentro de um card. */
export function EmptyState({ icon: Icone, title, text, action }: Props) {
    return (
        <div className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                <Icone className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 basis-40">
                <p className="text-base font-medium">{title}</p>
                {text && <p className="text-sm text-muted-foreground">{text}</p>}
            </div>
            {action && <div className="shrink-0">{action}</div>}
        </div>
    );
}
