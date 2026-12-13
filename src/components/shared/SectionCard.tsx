import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface Props {
    title: string;
    /** Link de texto à direita do título, como "Ver todas". */
    linkTo?: string;
    linkLabel?: string;
    children: ReactNode;
    "data-testid"?: string;
}

/** Único modelo de card: título fora, corpo branco com borda, linhas encostadas e separadas por um fio. */
export function SectionCard({ title, linkTo, linkLabel = "Ver todas", children, "data-testid": testId }: Props) {
    return (
        <section data-testid={testId}>
            <div className="mb-2 flex min-h-11 items-center justify-between">
                <h2 className="text-section">{title}</h2>
                {linkTo && (
                    <Link
                        to={linkTo}
                        className="-mr-2 flex min-h-11 items-center rounded-full px-2 text-sm font-medium text-primary transition-opacity hover:opacity-80 active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        {linkLabel}
                    </Link>
                )}
            </div>
            <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                {children}
            </div>
        </section>
    );
}
