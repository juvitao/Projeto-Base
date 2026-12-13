import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
    title: string;
    /** Segunda linha, apagada. */
    subtitle?: ReactNode;
    /** Valor à direita (dinheiro ou quantidade), sempre na cor do texto. */
    value?: ReactNode;
    /** Etiqueta de situação, embaixo do valor. */
    tag?: ReactNode;
    /** Círculo da esquerda: iniciais da cliente ou um ícone. */
    leading?: ReactNode;
    /** Destino por rota. Sem `to`, a linha é um botão e usa `onClick`. Sem os dois, é uma linha parada, sem seta. */
    to?: string;
    onClick?: () => void;
    "data-testid"?: string;
}

/** Iniciais para o círculo da linha: "Maria José" vira "MJ". */
export function iniciais(nome: string): string {
    const partes = nome.trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return "?";
    const primeira = partes[0][0];
    const ultima = partes.length > 1 ? partes[partes.length - 1][0] : "";
    return (primeira + ultima).toUpperCase();
}

/** Linha de lista: clicável inteira, com um destino só, ou parada (só título e valor). Mora dentro de um SectionCard. */
export function ListRow({ title, subtitle, value, tag, leading, to, onClick, "data-testid": testId }: Props) {
    const clicavel = !!to || !!onClick;
    const classe = cn(
        "flex w-full items-center gap-3 px-4 py-2 text-left",
        clicavel && "transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        subtitle || tag ? "min-h-16" : "min-h-14",
    );
    const conteudo = (
        <>
            {leading !== undefined && (
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-medium text-muted-foreground [&_svg]:size-5">
                    {leading}
                </span>
            )}
            <span className="min-w-0 flex-1">
                <span className="block break-words text-base font-medium">{title}</span>
                {subtitle && <span className="block break-words text-sm text-muted-foreground">{subtitle}</span>}
            </span>
            {(value !== undefined || tag) && (
                <span className="flex shrink-0 flex-col items-end gap-1">
                    {value !== undefined && <span className="text-base font-semibold tabular-nums">{value}</span>}
                    {tag}
                </span>
            )}
            {clicavel && <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />}
        </>
    );

    if (to) {
        return <Link to={to} className={classe} data-testid={testId}>{conteudo}</Link>;
    }
    if (onClick) {
        return <button type="button" onClick={onClick} className={classe} data-testid={testId}>{conteudo}</button>;
    }
    return <div className={classe} data-testid={testId}>{conteudo}</div>;
}
