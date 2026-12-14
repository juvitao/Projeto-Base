import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

export interface Atalho {
    label: string;
    icon: LucideIcon;
    /** Rota de destino. Sem ela, o atalho chama `onClick`. */
    to?: string;
    onClick?: () => void;
}

const CLASSE_DO_ITEM =
    "group flex min-w-0 flex-col items-center gap-2 rounded-2xl py-2 transition-transform duration-150 ease-out active:scale-[0.97] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** A fileira se divide pelo número de atalhos, para nunca sobrar coluna vazia. */
const COLUNAS: Record<number, string> = { 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5" };

/** Fileira de 2 a 4 atalhos redondos, sempre com nome. Mora dentro de um card (o do HeroNumber, em geral). */
export function QuickActions({ items }: { items: Atalho[] }) {
    return (
        <nav aria-label="Atalhos" className={`grid content-center items-start gap-2 px-2 py-3 ${COLUNAS[items.length] ?? "grid-cols-4"}`}>
            {items.map(({ label, icon: Icone, to, onClick }) => {
                const conteudo = (
                    <>
                        <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-primary-soft-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground group-active:bg-primary group-active:text-primary-foreground">
                            <Icone className="size-6" aria-hidden />
                        </span>
                        <span className="text-center text-caption font-medium text-foreground">{label}</span>
                    </>
                );
                return to ? (
                    <Link key={label} to={to} className={CLASSE_DO_ITEM}>{conteudo}</Link>
                ) : (
                    <button key={label} type="button" onClick={onClick} className={CLASSE_DO_ITEM}>{conteudo}</button>
                );
            })}
        </nav>
    );
}
