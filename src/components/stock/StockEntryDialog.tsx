import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Camera, Check, ChevronsUpDown, Loader2, Plus, X } from "lucide-react";
import { useBrands, useBrandProducts, useInventory, useInventoryActions, type ItemDeEstoque } from "@/hooks/useInventory";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { MonthYearInput } from "@/components/shared/MonthYearInput";
import { LoadError } from "@/components/shared/LoadError";
import { traduzErro } from "@/lib/errors";
import { stockEntrySchema, stockRestockSchema } from "@/lib/schemas/stockEntry";
import { primeiraMensagem } from "@/lib/schemas/common";
import { FORMAS_DE_RECEBER } from "@/lib/schemas/sale";
import { useToast } from "@/hooks/use-toast";
import { formatBRL, getPaymentLabel } from "@/lib/financial-utils";
import { getTodayStringInBrazil } from "@/lib/dateUtils";
import { SugestaoDeEscrita } from "@/components/shared/SugestaoDeEscrita";
import { MargemDoCusto } from "@/components/shared/MargemDoCusto";
import { cn } from "@/lib/utils";

interface Props {
    /** Item que está sendo reposto; sem ele, a entrada é de um produto escolhido na hora. */
    item?: ItemDeEstoque;
    onClose: () => void;
}

/**
 * Entrada de produto. O banco soma a quantidade, recalcula o custo médio, grava a
 * movimentação e, se pedido, lança a compra como gasto no caixa.
 * Quem usa só monta este diálogo enquanto ele está aberto, então cada abertura começa limpa.
 */
export function StockEntryDialog({ item, onClose }: Props) {
    const navigate = useNavigate();
    const { toast } = useToast();
    const { brands, error: brandsError, fetchBrands, createBrand } = useBrands();
    const { registerStockEntry } = useInventoryActions();
    const hoje = getTodayStringInBrazil();

    const [brandId, setBrandId] = useState(item?.brand_id ?? "");
    const [brandPopoverOpen, setBrandPopoverOpen] = useState(false);
    const [newBrandName, setNewBrandName] = useState<string | null>(null);
    const [isCreatingBrand, setIsCreatingBrand] = useState(false);
    const { products } = useBrandProducts(item ? "" : brandId);
    const { inventory } = useInventory();
    const nomesConhecidos = useMemo(() => [...inventory.map((i) => i.product_name), ...products.map((p) => p.name)], [inventory, products]);

    const [productName, setProductName] = useState(item?.product_name ?? "");
    const [category, setCategory] = useState(item?.category ?? "");
    const [quantity, setQuantity] = useState("1");
    const [unitCost, setUnitCost] = useState<number | null>(item && item.cost_price > 0 ? item.cost_price : null);
    const [salePrice, setSalePrice] = useState<number | null>(item ? item.sale_price : null);
    const [expiresMonth, setExpiresMonth] = useState<string | null>(null);
    const [minQuantity, setMinQuantity] = useState(item ? String(item.min_quantity) : "");
    const [entryDate, setEntryDate] = useState(hoje);
    const [registrarDespesa, setRegistrarDespesa] = useState(true);
    const [paymentMethod, setPaymentMethod] = useState<string>("pix");
    const [formError, setFormError] = useState<string | null>(null);

    const lucroPorUnidade = salePrice != null && unitCost != null ? salePrice - unitCost : null;
    const totalDaCompra = unitCost != null && Number(quantity) > 0 ? unitCost * Number(quantity) : null;

    const criarMarca = async () => {
        const nome = (newBrandName ?? "").trim();
        if (nome.length < 2) return;
        setIsCreatingBrand(true);
        try {
            const marca = await createBrand(nome);
            setBrandId(marca.id);
            setNewBrandName(null);
        } catch (err) {
            toast({ title: "A marca não foi criada", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsCreatingBrand(false);
        }
    };

    const salvar = async () => {
        const compra = {
            quantity: quantity.trim() === "" ? undefined : Number(quantity),
            unit_cost: unitCost ?? undefined,
            sale_price: salePrice ?? undefined,
            expires_month: expiresMonth,
            min_quantity: minQuantity.trim() === "" ? null : Number(minQuantity),
            entry_date: entryDate,
            registrar_despesa: registrarDespesa,
            payment_method: registrarDespesa ? paymentMethod : null,
        };
        const parsed = item
            ? stockRestockSchema.safeParse({ master_product_id: item.master_product_id, ...compra })
            : stockEntrySchema.safeParse({ brand_id: brandId, product_name: productName, category, ...compra });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        try {
            await registerStockEntry.mutateAsync(parsed.data);
            toast({
                title: "Entrada registrada",
                description: parsed.data.registrar_despesa && totalDaCompra != null
                    ? `${formatBRL(totalDaCompra)} anotado como gasto no caixa.`
                    : undefined,
            });
            onClose();
        } catch (err) {
            toast({ title: "A entrada não foi registrada", description: traduzErro(err), variant: "destructive" });
        }
    };

    const marcaEscolhida = brands.find((b) => b.id === brandId);
    const salvando = registerStockEntry.isPending;

    return (
        <FormSheet
            open
            onClose={onClose}
            busy={salvando}
            title={item ? "Dar entrada" : "Entrada de produto"}
            description={item ? `${item.product_name}. Hoje você tem ${item.quantity} em estoque.` : "Registre o que você comprou para vender."}
            footer={
                <Button onClick={salvar} disabled={salvando}>
                    {salvando && <Loader2 className="animate-spin" />}
                    {salvando ? "Salvando..." : "Adicionar ao estoque"}
                </Button>
            }
        >
                    {!item && (
                        <>
                            <Button
                                type="button"
                                variant="link"
                                size="sm"
                                className="-ml-2 self-start px-2"
                                onClick={() => navigate("/stock/entrada-foto")}
                            >
                                <Camera /> Entrar vários por foto ou planilha
                            </Button>

                            <div className="space-y-1.5">
                                <Label>Marca</Label>
                                {brandsError && <LoadError what="as marcas" message={brandsError} onRetry={fetchBrands} />}
                                {newBrandName !== null ? (
                                    <div className="flex gap-2">
                                        <Input
                                            autoFocus
                                            placeholder="Nome da nova marca"
                                            value={newBrandName}
                                            onChange={(e) => setNewBrandName(e.target.value)}
                                            onKeyDown={(e) => e.key === "Enter" && criarMarca()}
                                        />
                                        <Button type="button" onClick={criarMarca} disabled={isCreatingBrand || newBrandName.trim().length < 2} className="active:scale-95 transition-transform">
                                            {isCreatingBrand ? <Loader2 className="h-4 w-4 animate-spin" /> : "Criar"}
                                        </Button>
                                        <Button type="button" variant="ghost" size="icon" aria-label="Desistir da nova marca" onClick={() => setNewBrandName(null)} className="active:scale-95 transition-transform">
                                            <X className="h-4 w-4" />
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="flex gap-2">
                                        <Popover open={brandPopoverOpen} onOpenChange={setBrandPopoverOpen}>
                                            <PopoverTrigger asChild>
                                                <Button type="button" variant="outline" role="combobox" aria-expanded={brandPopoverOpen} className="min-w-0 flex-1 justify-between rounded-lg border-input bg-card px-3 font-normal">
                                                    {marcaEscolhida ? marcaEscolhida.name : <span className="text-muted-foreground">Escolher marca</span>}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                                <Command>
                                                    <CommandInput placeholder="Buscar marca" />
                                                    <CommandList>
                                                        <CommandEmpty>Nenhuma marca encontrada.</CommandEmpty>
                                                        <CommandGroup>
                                                            {brands.map((b) => (
                                                                <CommandItem key={b.id} value={b.name} onSelect={() => { setBrandId(b.id); setBrandPopoverOpen(false); }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", brandId === b.id ? "opacity-100" : "opacity-0")} />
                                                                    {b.name}
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                        <Button type="button" variant="outline" size="icon" aria-label="Criar nova marca" title="Criar nova marca" onClick={() => setNewBrandName("")} className="shrink-0 active:scale-95 transition-transform">
                                            <Plus className="h-4 w-4" />
                                        </Button>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="entrada-produto">Produto</Label>
                                <Input
                                    id="entrada-produto"
                                    list="entrada-produtos-da-marca"
                                    placeholder="Ex.: Perfume Malbec Gold 100ml"
                                    value={productName}
                                    onChange={(e) => setProductName(e.target.value)}
                                />
                                <SugestaoDeEscrita texto={productName} nomesConhecidos={nomesConhecidos} onUsar={setProductName} />
                                <datalist id="entrada-produtos-da-marca">
                                    {products.map((p) => <option key={p.id} value={p.name} />)}
                                </datalist>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="entrada-categoria">Categoria (opcional)</Label>
                                <Input id="entrada-categoria" placeholder="Perfumaria, corpo, rosto" value={category} onChange={(e) => setCategory(e.target.value)} />
                            </div>
                        </>
                    )}

                    <div className="grid grid-cols-2 items-end gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="entrada-quantidade">Quantidade</Label>
                            <Input id="entrada-quantidade" type="number" inputMode="numeric" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="entrada-data">Data da compra</Label>
                            <Input id="entrada-data" type="date" max={hoje} value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="entrada-custo">Quanto você pagou em cada</Label>
                            <MoneyInput id="entrada-custo" value={unitCost} onChange={setUnitCost} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="entrada-venda">Por quanto vai vender</Label>
                            <MoneyInput id="entrada-venda" value={salePrice} onChange={setSalePrice} />
                        </div>
                    </div>
                    <MargemDoCusto id="entrada-margem" preco={salePrice} custo={unitCost} onCusto={setUnitCost} />
                    {lucroPorUnidade != null && (
                        <p className={cn("text-caption", lucroPorUnidade < 0 ? "text-destructive-text" : "text-muted-foreground")}>
                            {lucroPorUnidade < 0
                                ? `Atenção: você perde ${formatBRL(-lucroPorUnidade)} por unidade com esse preço.`
                                : `Seu lucro por unidade: ${formatBRL(lucroPorUnidade)}`}
                        </p>
                    )}

                    <div className="space-y-1.5">
                        <Label htmlFor="entrada-validade">Validade (opcional)</Label>
                        <MonthYearInput id="entrada-validade" value={expiresMonth} onChange={setExpiresMonth} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="entrada-minimo">Avisar quando tiver esta quantidade ou menos (opcional)</Label>
                        <Input id="entrada-minimo" type="number" inputMode="numeric" min="0" step="1" placeholder="Sem aviso" value={minQuantity} onChange={(e) => setMinQuantity(e.target.value)} />
                    </div>

                    <div className="rounded-2xl border p-3 space-y-3 border-border bg-card">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                            <Checkbox checked={registrarDespesa} onCheckedChange={(v) => setRegistrarDespesa(v === true)} className="mt-0.5" />
                            <span className="text-sm">
                                Anotar essa compra como gasto no caixa
                                {totalDaCompra != null && <span className="block text-caption text-muted-foreground">Total da compra: {formatBRL(totalDaCompra)}</span>}
                            </span>
                        </label>
                        {registrarDespesa && (
                            <div className="space-y-1.5">
                                <Label htmlFor="entrada-pagamento">Como você pagou</Label>
                                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                                    <SelectTrigger id="entrada-pagamento"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {FORMAS_DE_RECEBER.map((f) => <SelectItem key={f} value={f}>{getPaymentLabel(f)}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                    </div>

                    {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
        </FormSheet>
    );
}
