import { Button } from "@/components/ui/button";
import { FormSheet } from "@/components/shared/FormSheet";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import type { ItemDeEstoque } from "@/hooks/useInventory";
import { StockTags } from "@/components/stock/StockTags";
import { formatDateBR } from "@/lib/dateUtils";
import { formatBRL } from "@/lib/financial-utils";
import { Archive, History, Pencil, Plus, Scale } from "lucide-react";

export type AcaoDoItem = "entrada" | "ajuste" | "historico" | "editar" | "arquivar";

interface Props {
    item: ItemDeEstoque;
    onClose: () => void;
    onAction: (acao: AcaoDoItem) => void;
}

/** Ficha do produto no estoque: os números dele e o que dá para fazer. */
export function StockItemSheet({ item, onClose, onAction }: Props) {
    const ganho = item.sale_price - item.cost_price;
    const linhas: [string, string][] = [
        ["Você paga", item.cost_price > 0 ? formatBRL(item.cost_price) : "Sem custo informado"],
        ["Você vende por", formatBRL(item.sale_price)],
        ...(item.cost_price > 0 ? [[ganho >= 0 ? "Ganha por unidade" : "Perde por unidade", formatBRL(Math.abs(ganho))] as [string, string]] : []),
        ["Validade", item.expires_on ? formatDateBR(item.expires_on) : "Sem validade informada"],
        ["Aviso de pouco estoque", item.min_quantity > 0 ? `Com ${item.min_quantity} ou menos` : "Desligado"],
    ];

    return (
        <FormSheet
            open
            onClose={onClose}
            title={item.product_name}
            description={[item.brand_name, item.category].filter(Boolean).join(", ") || "Sem marca"}
            footer={<Button onClick={() => onAction("entrada")}><Plus /> Dar entrada</Button>}
            data-testid="ficha-do-produto"
        >
            <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
                <p className="text-sm font-medium text-muted-foreground">Em estoque</p>
                <p className="text-hero tabular-nums">{item.quantity === 1 ? "1 unidade" : `${item.quantity} unidades`}</p>
                <StockTags item={item} />
            </div>

            <SectionCard title="Preço e avisos" className="h-auto">
                {linhas.map(([rotulo, valor]) => (
                    <ListRow key={rotulo} title={rotulo} value={<span className="font-medium">{valor}</span>} />
                ))}
            </SectionCard>

            <SectionCard title="O que você pode fazer" className="h-auto">
                <ListRow leading={<Scale aria-hidden />} title="Ajustar quantidade" subtitle="Contagem, perda ou uso próprio" onClick={() => onAction("ajuste")} />
                <ListRow leading={<Pencil aria-hidden />} title="Editar preços e avisos" onClick={() => onAction("editar")} />
                <ListRow leading={<History aria-hidden />} title="Ver movimentações" onClick={() => onAction("historico")} />
            </SectionCard>

            <div>
                <Button variant="link" size="sm" className="px-2 text-destructive-text" onClick={() => onAction("arquivar")}>
                    <Archive /> Arquivar produto
                </Button>
            </div>
        </FormSheet>
    );
}
