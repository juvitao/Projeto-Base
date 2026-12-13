import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useInventoryActions, type ItemDeEstoque } from "@/hooks/useInventory";
import { traduzErro } from "@/lib/errors";
import { MOTIVOS_DE_AJUSTE, stockAdjustSchema } from "@/lib/schemas/stockEntry";
import { primeiraMensagem } from "@/lib/schemas/common";

interface Props {
    item: ItemDeEstoque;
    onClose: () => void;
}

/**
 * Ajuste de quantidade na mão (contagem, perda, vencido, uso próprio). Vai para o
 * histórico do produto com o motivo e não mexe no caixa. Compra nova é "Dar entrada".
 * Quem usa só monta este diálogo enquanto ele está aberto.
 */
export function StockAdjustDialog({ item, onClose }: Props) {
    const { toast } = useToast();
    const { adjustStock } = useInventoryActions();
    const [quantity, setQuantity] = useState(String(item.quantity));
    const [motivo, setMotivo] = useState("");
    const [detalhe, setDetalhe] = useState("");
    const [formError, setFormError] = useState<string | null>(null);

    const salvar = async () => {
        const parsed = stockAdjustSchema.safeParse({
            new_quantity: quantity.trim() === "" ? undefined : Number(quantity),
            motivo: motivo || undefined,
            detalhe,
        });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        if (parsed.data.new_quantity === item.quantity) {
            setFormError("A quantidade está igual à de hoje. Mude o número para ajustar.");
            return;
        }
        setFormError(null);
        try {
            await adjustStock.mutateAsync({ inventoryId: item.id, dados: parsed.data });
            toast({ title: `Estoque ajustado para ${parsed.data.new_quantity}` });
            onClose();
        } catch (err) {
            toast({ title: "O estoque não foi ajustado", description: traduzErro(err), variant: "destructive" });
        }
    };

    return (
        <Dialog open onOpenChange={(aberto) => !aberto && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>Ajustar quantidade</DialogTitle>
                    <DialogDescription>
                        {item.product_name}. Hoje o sistema mostra {item.quantity}. Se você comprou mais, use "Dar entrada".
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="ajuste-quantidade">Quantas você tem de verdade</Label>
                        <Input id="ajuste-quantidade" type="number" inputMode="numeric" min="0" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="ajuste-motivo">Motivo</Label>
                        <Select value={motivo} onValueChange={setMotivo}>
                            <SelectTrigger id="ajuste-motivo"><SelectValue placeholder="Escolher motivo" /></SelectTrigger>
                            <SelectContent>
                                {MOTIVOS_DE_AJUSTE.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="ajuste-detalhe">Detalhe (opcional)</Label>
                        <Input id="ajuste-detalhe" maxLength={200} placeholder="Ex.: quebrou na entrega" value={detalhe} onChange={(e) => setDetalhe(e.target.value)} />
                    </div>
                    {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={adjustStock.isPending} className="active:scale-95 transition-transform">Cancelar</Button>
                    <Button onClick={salvar} disabled={adjustStock.isPending} className="active:scale-95 transition-transform">
                        {adjustStock.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Salvar ajuste
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
