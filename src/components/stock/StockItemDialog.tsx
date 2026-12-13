import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ItemDeEstoque } from "@/hooks/useInventory";
import { StockTags } from "@/components/stock/StockTags";
import { formatDateBR } from "@/lib/dateUtils";
import { formatBRL } from "@/lib/financial-utils";

export type AcaoDoItem = "entrada" | "ajuste" | "historico" | "editar" | "arquivar";

interface Props {
    item: ItemDeEstoque;
    onClose: () => void;
    onAction: (acao: AcaoDoItem) => void;
}

/** Ficha do produto no estoque: os números dele e o que dá para fazer. */
export function StockItemDialog({ item, onClose, onAction }: Props) {
    const ganho = item.sale_price - item.cost_price;
    const linhas: [string, string][] = [
        ["Em estoque", item.quantity === 1 ? "1 unidade" : `${item.quantity} unidades`],
        ["Você paga", item.cost_price > 0 ? formatBRL(item.cost_price) : "Sem custo informado"],
        ["Você vende por", formatBRL(item.sale_price)],
        ...(item.cost_price > 0 ? [[ganho >= 0 ? "Ganha por unidade" : "Perde por unidade", formatBRL(Math.abs(ganho))] as [string, string]] : []),
        ["Validade", item.expires_on ? formatDateBR(item.expires_on) : "Sem validade informada"],
        ["Aviso de pouco estoque", item.min_quantity > 0 ? `Com ${item.min_quantity} ou menos` : "Desligado"],
    ];
    const acaoDeTexto = "h-auto justify-start p-0 active:opacity-70";

    return (
        <Dialog open onOpenChange={(aberto) => !aberto && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>{item.product_name}</DialogTitle>
                    <DialogDescription>{[item.brand_name, item.category].filter(Boolean).join(", ") || "Sem marca"}</DialogDescription>
                </DialogHeader>
                <StockTags item={item} />
                <dl className="divide-y text-sm">
                    {linhas.map(([rotulo, valor]) => (
                        <div key={rotulo} className="flex items-center justify-between gap-3 py-2">
                            <dt className="text-muted-foreground">{rotulo}</dt>
                            <dd className="font-medium tabular-nums text-right">{valor}</dd>
                        </div>
                    ))}
                </dl>
                <Button className="w-full active:scale-95 transition-transform" onClick={() => onAction("entrada")}>Dar entrada</Button>
                <div className="flex flex-col items-start gap-3">
                    <Button variant="link" className={acaoDeTexto} onClick={() => onAction("ajuste")}>Ajustar quantidade</Button>
                    <Button variant="link" className={acaoDeTexto} onClick={() => onAction("editar")}>Editar preços e avisos</Button>
                    <Button variant="link" className={acaoDeTexto} onClick={() => onAction("historico")}>Ver movimentações</Button>
                    <Button variant="link" className={`${acaoDeTexto} text-destructive-text`} onClick={() => onAction("arquivar")}>Arquivar produto</Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
