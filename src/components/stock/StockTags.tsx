import { AlertCircle, Clock } from "lucide-react";
import type { ItemDeEstoque } from "@/hooks/useInventory";
import { formatDateBR } from "@/lib/dateUtils";

const AVISO = "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400";
const PERIGO = "bg-destructive/10 text-destructive";

/** Etiquetas de um item do estoque (acabou, acabando, vencido, vence em), sempre com texto. Sem aviso, não mostra nada. */
export function StockTags({ item }: { item: ItemDeEstoque }) {
    const etiquetas: { texto: string; classe: string; icone: typeof Clock }[] = [];
    if (item.quantity === 0) etiquetas.push({ texto: "Acabou", classe: PERIGO, icone: AlertCircle });
    else if (item.is_low_stock) etiquetas.push({ texto: "Acabando", classe: AVISO, icone: Clock });
    if (item.expiry_status === "vencido") etiquetas.push({ texto: "Vencido", classe: PERIGO, icone: AlertCircle });
    else if (item.expiry_status === "vence_em_30_dias" && item.expires_on) {
        etiquetas.push({ texto: `Vence ${formatDateBR(item.expires_on).slice(0, 5)}`, classe: AVISO, icone: Clock });
    }
    if (etiquetas.length === 0) return null;

    return (
        <div className="flex flex-wrap gap-1.5">
            {etiquetas.map(({ texto, classe, icone: Icone }) => (
                <span key={texto} className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap ${classe}`}>
                    <Icone className="w-3.5 h-3.5" />
                    {texto}
                </span>
            ))}
        </div>
    );
}
