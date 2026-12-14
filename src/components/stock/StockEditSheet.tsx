import { useState, type FormEvent } from "react";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useInventoryActions, type ItemDeEstoque } from "@/hooks/useInventory";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { MargemDoCusto } from "@/components/shared/MargemDoCusto";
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
 * Quem usa só monta esta folha enquanto ela está aberta.
 */
export function StockEditSheet({ item, onClose }: Props) {
    const { toast } = useToast();
    const { updateItem } = useInventoryActions();
    const mesAtual = item.expires_on ? item.expires_on.slice(0, 7) : null;
    const [costPrice, setCostPrice] = useState<number | null>(item.cost_price);
    const [salePrice, setSalePrice] = useState<number | null>(item.sale_price);
    const [minQuantity, setMinQuantity] = useState(String(item.min_quantity));
    const [expiresMonth, setExpiresMonth] = useState<string | null>(mesAtual);
    const [formError, setFormError] = useState<string | null>(null);

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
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
        <FormSheet
            open
            onClose={onClose}
            busy={updateItem.isPending}
            onSubmit={salvar}
            title="Editar preços e avisos"
            description={item.product_name}
            footer={
                <Button type="submit" disabled={updateItem.isPending}>
                    {updateItem.isPending && <Loader2 className="animate-spin" />}
                    Salvar
                </Button>
            }
        >
            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                    <Label htmlFor="editar-custo">Você paga</Label>
                    <MoneyInput id="editar-custo" value={costPrice} onChange={setCostPrice} />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="editar-venda">Você vende por</Label>
                    <MoneyInput id="editar-venda" value={salePrice} onChange={setSalePrice} />
                </div>
                <div className="col-span-2"><MargemDoCusto id="editar-margem" preco={salePrice} custo={costPrice} onCusto={setCostPrice} /></div>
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
        </FormSheet>
    );
}
