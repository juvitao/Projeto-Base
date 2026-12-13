import { AlertCircle, Check, Clock, type LucideIcon } from "lucide-react";
import { situacaoDaParcela, type Parcela, type SituacaoDaParcela } from "@/hooks/useReceivables";
import { StatusTag, type TomDaEtiqueta } from "@/components/shared/StatusTag";
import { getTodayStringInBrazil } from "@/lib/dateUtils";

const ETIQUETAS: Record<SituacaoDaParcela, { texto: string; tom: TomDaEtiqueta; icone?: LucideIcon }> = {
    paga: { texto: "Pago", tom: "resolvido", icone: Check },
    cancelada: { texto: "Cancelada", tom: "neutro" },
    atrasada: { texto: "Atrasado", tom: "perigo", icone: AlertCircle },
    parcial: { texto: "Parcial", tom: "atencao", icone: Clock },
    em_dia: { texto: "Em dia", tom: "neutro" },
};

/** Etiqueta da situação da parcela, sempre com texto (nunca só cor). */
export function ReceivableTag({ parcela }: { parcela: Parcela }) {
    const situacao = situacaoDaParcela(parcela);
    if ((situacao === "em_dia" || situacao === "parcial") && parcela.due_date === getTodayStringInBrazil()) {
        return <StatusTag tone="atencao" icon={Clock}>Vence hoje</StatusTag>;
    }
    const etiqueta = ETIQUETAS[situacao];
    return <StatusTag tone={etiqueta.tom} icon={etiqueta.icone}>{etiqueta.texto}</StatusTag>;
}
