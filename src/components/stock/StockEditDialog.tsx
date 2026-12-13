import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useInventoryActions, type ItemDeEstoque } from "@/hooks/useInventory";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { MonthYearInput } from "@/components/shared/MonthYearInput";
import { ultimoDiaDoMes } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { stockEditSchema } from "@/lib/schemas/stockEntry";
import { primeiraMensagem } from "@/lib/schemas/common";

interface Props {
    item: ItemDeEstoque;
    onClose: () => void;
}

/**
 * Preços, aviso de pouco estoque e validade de um item. Quantidade não se edita aqui:
 * passa por "Dar entrada" ou "Ajustar quantidade", que deixam rastro no histórico.
 * Quem usa só monta este diálogo enquanto ele está aberto.
 */
export function StockEditDialog({ item, onClose }: Props) {
    const { toast } = useToast();
    const { updateItem } = useInventoryActions();
    const mesAtual = item.expires_on ? item.expires_on.slice(0, 7) : null;
    const [costPrice, setCostPrice] = useState<number | null>(item.cost_price);
    const [salePrice, setSalePrice] = useState<number | null>(item.sale_price);
    const [minQuantity, setMinQuantity] = useState(String(item.min_quantity));
    const [expiresMonth, setExpiresMonth] = useState<string | null>(mesAtual);
    const [formError, setFormError] = useState<string | null>(null);

    const salvar = async () => {
        // Mês intocado mantém o dia exato já gravado; mês novo vale até o último dia dele
        const expiresOn = expiresMonth === mesAtual ? item.expires_on : expiresMonth ? ultimoDiaDoMes(expiresMonth) : null;
        const parsed = stockEditSchema.safeParse({
            cost_price: costPrice ?? undefined,
            sale_price: salePrice ?? undefined,
            min_quantity: minQuantity.trim() === "" ? 0 : Number(minQuantity),
            expires_on: expiresOn,
        });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        try {
            await updateItem.mutateAsync({ inventoryId: item.id, dados: parsed.data });
            toast({ title: "Produto atualizado" });
            onClose();
        } catch (err) {
            toast({ title: "O produto não foi atualizado", description: traduzErro(err), variant: "destructive" });
        }
    };

    return (
        <Dialog open onOpenChange={(aberto) => !aberto && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>Editar preços e avisos</DialogTitle>
                    <DialogDescription>{item.product_name}</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="editar-custo">Você paga</Label>
                            <MoneyInput id="editar-custo" value={costPrice} onChange={setCostPrice} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="editar-venda">Você vende por</Label>
                            <MoneyInput id="editar-venda" value={salePrice} onChange={setSalePrice} />
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="editar-minimo">Avisar quando tiver esta quantidade ou menos</Label>
                        <Input id="editar-minimo" type="number" inputMode="numeric" min="0" step="1" value={minQuantity} onChange={(e) => setMinQuantity(e.target.value)} />
                        <p className="text-caption text-muted-foreground">Zero desliga o aviso.</p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="editar-validade">Validade</Label>
                        <MonthYearInput id="editar-validade" value={expiresMonth} onChange={setExpiresMonth} />
                    </div>
                    {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={updateItem.isPending} className="active:scale-95 transition-transform">Cancelar</Button>
                    <Button onClick={salvar} disabled={updateItem.isPending} className="active:scale-95 transition-transform">
                        {updateItem.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Salvar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
