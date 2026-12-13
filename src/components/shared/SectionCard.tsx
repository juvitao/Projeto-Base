import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface Props {
    title: string;
    /** Link de texto à direita do título, como "Ver todas". */
    linkTo?: string;
    linkLabel?: string;
    /** No lugar do link: um controle pequeno à direita do título (pílulas de filtro, por exemplo). */
    headerAction?: ReactNode;
    children: ReactNode;
    className?: string;
    "data-testid"?: string;
}

/**
 * Único modelo de card: título dentro, no topo, e as linhas encostadas nas bordas, separadas por um fio.
 * Ocupa a altura toda da célula da grade, para ficar igual ao card vizinho.
 */
export function SectionCard({ title, linkTo, linkLabel = "Ver todas", headerAction, children, className, "data-testid": testId }: Props) {
    return (
        <section data-testid={testId} className={cn("flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card", className)}>
            <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-4 py-1.5">
                <h2 className="text-section">{title}</h2>
                {headerAction}
                {linkTo && !headerAction && (
                    <Link
                        to={linkTo}
                        className="-mr-2 flex min-h-11 items-center rounded-full px-2 text-sm font-medium text-primary transition-opacity hover:opacity-80 active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        {linkLabel}
                    </Link>
                )}
            </header>
            <div className="divide-y divide-border">{children}</div>
        </section>
    );
}
