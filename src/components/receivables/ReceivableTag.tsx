import { AlertCircle, Check } from "lucide-react";
import { situacaoDaParcela, type Parcela, type SituacaoDaParcela } from "@/hooks/useReceivables";

const ETIQUETAS: Record<SituacaoDaParcela, { texto: string; classe: string; icone?: typeof Check }> = {
    paga: { texto: "Paga", classe: "bg-primary/10 text-primary", icone: Check },
    cancelada: { texto: "Cancelada", classe: "bg-muted text-muted-foreground" },
    atrasada: { texto: "Atrasada", classe: "bg-destructive/10 text-destructive", icone: AlertCircle },
    parcial: { texto: "Parcial", classe: "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400" },
    em_dia: { texto: "Em dia", classe: "bg-muted text-muted-foreground" },
};

/** Etiqueta da situação da parcela, sempre com texto (nunca só cor). */
export function ReceivableTag({ parcela }: { parcela: Parcela }) {
    const etiqueta = ETIQUETAS[situacaoDaParcela(parcela)];
    const Icone = etiqueta.icone;
    return (
        <span className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap ${etiqueta.classe}`}>
            {Icone && <Icone className="w-3.5 h-3.5" />}
            {etiqueta.texto}
        </span>
    );
}
