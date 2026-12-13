import { AlertCircle, Clock } from "lucide-react";
import type { ItemDeEstoque } from "@/hooks/useInventory";
import { StatusTag, type TomDaEtiqueta } from "@/components/shared/StatusTag";
import { formatDateBR } from "@/lib/dateUtils";

const AVISO: TomDaEtiqueta = "atencao";
const PERIGO: TomDaEtiqueta = "perigo";

/** Etiquetas de um item do estoque (acabou, acabando, vencido, vence em), sempre com texto. Sem aviso, não mostra nada. */
export function StockTags({ item }: { item: ItemDeEstoque }) {
    const etiquetas: { texto: string; tom: TomDaEtiqueta; icone: typeof Clock }[] = [];
    if (item.quantity === 0) etiquetas.push({ texto: "Acabou", tom: PERIGO, icone: AlertCircle });
    else if (item.is_low_stock) etiquetas.push({ texto: "Acabando", tom: AVISO, icone: Clock });
    if (item.expiry_status === "vencido") etiquetas.push({ texto: "Vencido", tom: PERIGO, icone: AlertCircle });
    else if (item.expiry_status === "vence_em_30_dias" && item.expires_on) {
        etiquetas.push({ texto: `Vence ${formatDateBR(item.expires_on).slice(0, 5)}`, tom: AVISO, icone: Clock });
    }
    if (etiquetas.length === 0) return null;

    return (
        <div className="flex flex-wrap gap-1.5">
            {etiquetas.map(({ texto, tom, icone }) => (
                <StatusTag key={texto} tone={tom} icon={icone}>{texto}</StatusTag>
            ))}
        </div>
    );
}
