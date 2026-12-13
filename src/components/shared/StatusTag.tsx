import type { LucideIcon } from "lucide-react";

export type TomDaEtiqueta = "neutro" | "atencao" | "perigo" | "resolvido";

const CLASSES: Record<TomDaEtiqueta, string> = {
    neutro: "bg-muted text-muted-foreground",
    atencao: "bg-warning-soft text-warning",
    perigo: "bg-destructive-soft text-destructive-text",
    resolvido: "bg-primary-soft text-primary-soft-foreground",
};

interface Props {
    tone: TomDaEtiqueta;
    /** Obrigatório nos tons de alerta: a cor nunca vai sozinha. */
    icon?: LucideIcon;
    children: string;
}

/** Etiqueta de situação: pílula de 24 px, sempre com texto. */
export function StatusTag({ tone, icon: Icone, children }: Props) {
    return (
        <span className={`inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-caption font-medium ${CLASSES[tone]}`}>
            {Icone && <Icone className="size-3.5" aria-hidden />}
            {children}
        </span>
    );
}
