import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { AlertCircle, Check, ChevronsUpDown, Clock, Loader2, Package, Plus } from "lucide-react";
import { Page, PageGrid } from "@/components/shared/Page";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusTag } from "@/components/shared/StatusTag";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { useBrands } from "@/hooks/useInventory";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import { useToast } from "@/hooks/use-toast";
import { formatBRL } from "@/lib/financial-utils";
import { cn } from "@/lib/utils";
import type { BulkInventoryItem } from "@/hooks/useBulkInventory";

interface Props {
    initialItems: BulkInventoryItem[];
    /** Volta para a escolha (foto, planilha ou digitando) e descarta a lista. */
    onCancel: () => void;
    /** O segundo valor diz se a compra entra como gasto no caixa. */
    onConfirm: (items: BulkInventoryItem[], registrarDespesa: boolean) => Promise<void>;
    isCommitting: boolean;
}

/** Custo a partir do preço de venda e da comissão: custo = venda - (venda * comissão / 100). */
function calcCost(salePrice: number, commissionPct: number): number {
    if (salePrice <= 0 || commissionPct <= 0) return 0;
    return Math.round((salePrice - salePrice * (commissionPct / 100)) * 100) / 100;
}

/** Conferência da entrada em lote: cada produto é um bloco de campos; nada vai para o estoque antes de ela confirmar. */
export function BulkInventoryReview({ initialItems, onCancel, onConfirm, isCommitting }: Props) {
    const { toast } = useToast();
    const { profile } = useAuth();
    const { brands, createBrand } = useBrands();
    const [items, setItems] = useState<BulkInventoryItem[]>(initialItems);

    // Preço e comissão aplicados em todos de uma vez
    const [defaultSalePrice, setDefaultSalePrice] = useState<number | null>(null);
    const [defaultCommission, setDefaultCommission] = useState("30");
    const [registrarDespesa, setRegistrarDespesa] = useState(false);

    // A comissão padrão vem do perfil da conta logada (Configurações), nunca do navegador
    useEffect(() => {
        if (profile?.default_commission != null) setDefaultCommission(String(profile.default_commission));
    }, [profile?.default_commission]);

    const applyDefaultsToAll = () => {
        const sale = defaultSalePrice ?? 0;
        const comm = parseFloat(defaultCommission) || 0;
        if (sale <= 0) {
            toast({ title: "Escreva primeiro o preço de venda", variant: "destructive" });
            return;
        }
        setItems((prev) => prev.map((it) => ({ ...it, sale_price: sale, cost_price: calcCost(sale, comm) })));
        toast({ title: items.length === 1 ? "Preço aplicado em 1 produto" : `Preço aplicado em ${items.length} produtos` });
    };

    const updateItem = (idx: number, patch: Partial<BulkInventoryItem>) => {
        setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
    };

    const removeItem = (idx: number) => {
        setItems((prev) => prev.filter((_, i) => i !== idx));
    };

    const addEmptyRow = () => {
        setItems((prev) => [...prev, { brand_name: "", product_name: "", quantity: 1, sale_price: 0, cost_price: 0, _ui: { from: "manual" } }]);
    };

    // Cria a marca e já escolhe ela no produto
    const handleCreateBrandForRow = async (idx: number, name: string) => {
        try {
            const brand = await createBrand(name);
            updateItem(idx, { brand_id: brand.id, brand_name: brand.name });
            toast({ title: `Marca "${brand.name}" criada` });
        } catch (err) {
            toast({ title: "A marca não foi criada", description: traduzErro(err), variant: "destructive" });
        }
    };

    // Conferência antes de enviar (espelha o que o banco valida)
    const invalidRows = useMemo(() => {
        const errors: Record<number, string> = {};
        items.forEach((it, i) => {
            if (!it.brand_name?.trim()) errors[i] = "Falta a marca";
            else if (!it.product_name?.trim()) errors[i] = "Falta o nome";
            else if (!it.quantity || it.quantity <= 0) errors[i] = "Falta a quantidade";
            else if (!it.sale_price || it.sale_price <= 0) errors[i] = "Falta o preço";
            else if (it.expiration_date && !/^(0[1-9]|1[0-2])\/\d{4}$/.test(it.expiration_date)) errors[i] = "Validade é MM/AAAA";
        });
        return errors;
    }, [items]);

    const comErro = Object.keys(invalidRows).length;
    const canSubmit = items.length > 0 && comErro === 0 && !isCommitting;

    const handleSubmit = async () => {
        if (!canSubmit) {
            toast({
                title: comErro === 1 ? "1 produto precisa de ajuste" : `${comErro} produtos precisam de ajuste`,
                description: "Eles estão marcados em vermelho na lista.",
                variant: "destructive",
            });
            return;
        }
        await onConfirm(items, registrarDespesa);
    };

    const totalDaCompra = items.reduce((soma, it) => soma + (it.quantity || 0) * (it.cost_price || 0), 0);

    return (
        <Page
            title="Conferir os produtos"
            subtitle="Acerte nome, quantidade e preço antes de guardar"
            onBack={isCommitting ? undefined : onCancel}
            action={
                <Button onClick={handleSubmit} disabled={isCommitting || items.length === 0}>
                    {isCommitting && <Loader2 className="animate-spin" />}
                    {items.length === 1 ? "Adicionar 1 produto" : `Adicionar ${items.length} produtos`}
                </Button>
            }
        >
            <PageGrid>
                <SectionCard title="Mesmo preço para todos">
                    <div className="grid grid-cols-2 gap-3 p-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="lote-preco-padrao">Preço de venda</Label>
                            <MoneyInput id="lote-preco-padrao" value={defaultSalePrice} onChange={setDefaultSalePrice} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="lote-comissao-padrao">Comissão (%)</Label>
                            <Input id="lote-comissao-padrao" type="number" inputMode="decimal" step="1" min="0" max="100" value={defaultCommission} onChange={(e) => setDefaultCommission(e.target.value)} />
                        </div>
                        <Button variant="outline" className="col-span-2" onClick={applyDefaultsToAll} disabled={items.length === 0}>
                            Aplicar a todos
                        </Button>
                        <p className="col-span-2 text-sm text-muted-foreground">Depois dá para mudar produto por produto.</p>
                    </div>
                </SectionCard>

                <SectionCard title="Caixa">
                    <label htmlFor="lote-gasto" className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-2">
                        <span className="min-w-0 flex-1">
                            <span className="block text-base font-medium">Lançar essa compra como gasto</span>
                            <span className="block text-sm text-muted-foreground">Entra no caixa de hoje, um gasto por produto</span>
                        </span>
                        <Switch id="lote-gasto" checked={registrarDespesa} onCheckedChange={setRegistrarDespesa} />
                    </label>
                    <ListRow title="Total da compra" subtitle="Pelo que você paga em cada produto" value={formatBRL(totalDaCompra)} />
                </SectionCard>
            </PageGrid>

            <SectionCard
                title={items.length === 1 ? "1 produto" : `${items.length} produtos`}
                headerAction={
                    <Button variant="link" size="sm" className="-mr-2 px-2" onClick={addEmptyRow}>
                        <Plus /> Acrescentar produto
                    </Button>
                }
                data-testid="lote-produtos"
            >
                {items.length === 0 && (
                    <EmptyState icon={Package} title="Nenhum produto na lista" text="Acrescente um produto ou volte e tente outra foto ou planilha." />
                )}
                {items.map((it, idx) => {
                    const rowError = invalidRows[idx];
                    const lowConfidence = (it._ui?.confidence ?? 1) < 0.5;
                    // A comissão mostrada sai do custo e do preço; mudar ela refaz o custo na hora
                    const currentCommission = it.sale_price > 0
                        ? Math.round(((it.sale_price - it.cost_price) / it.sale_price) * 100)
                        : parseFloat(defaultCommission) || 0;
                    const campo = (nome: string) => `lote-${idx}-${nome}`;

                    return (
                        <div key={idx} className="space-y-3 p-4" data-testid="lote-produto">
                            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-base font-medium">Produto {idx + 1}</p>
                                    {rowError
                                        ? <StatusTag tone="perigo" icon={AlertCircle}>{rowError}</StatusTag>
                                        : lowConfidence && <StatusTag tone="atencao" icon={Clock}>Confira, a foto não ficou clara</StatusTag>}
                                </div>
                                <Button variant="link" size="sm" className="-mr-2 px-2 text-destructive-text" onClick={() => removeItem(idx)}>
                                    Tirar da lista
                                </Button>
                            </div>
                            <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1.2fr_1.8fr_96px_136px_112px_120px]">
                                <div className="col-span-2 space-y-1.5 lg:col-span-1">
                                    <Label htmlFor={campo("marca")}>Marca</Label>
                                    <BrandCombobox
                                        id={campo("marca")}
                                        value={it.brand_id}
                                        label={it.brand_name}
                                        brands={brands}
                                        onSelect={(b) => updateItem(idx, { brand_id: b.id, brand_name: b.name })}
                                        onCreate={(name) => handleCreateBrandForRow(idx, name)}
                                    />
                                </div>
                                <div className="col-span-2 space-y-1.5 lg:col-span-1">
                                    <Label htmlFor={campo("produto")}>Produto</Label>
                                    <Input
                                        id={campo("produto")}
                                        value={it.product_name}
                                        onChange={(e) => updateItem(idx, { product_name: e.target.value, master_product_id: undefined })}
                                        placeholder="Nome do produto"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor={campo("quantidade")}>Quantidade</Label>
                                    <Input
                                        id={campo("quantidade")}
                                        type="number"
                                        inputMode="numeric"
                                        min="1"
                                        value={it.quantity}
                                        onChange={(e) => updateItem(idx, { quantity: parseInt(e.target.value) || 0 })}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor={campo("venda")}>Preço de venda</Label>
                                    <MoneyInput
                                        id={campo("venda")}
                                        value={it.sale_price || null}
                                        onChange={(valor) => {
                                            const sale = valor ?? 0;
                                            updateItem(idx, { sale_price: sale, cost_price: calcCost(sale, currentCommission) });
                                        }}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor={campo("comissao")}>Comissão (%)</Label>
                                    <Input
                                        id={campo("comissao")}
                                        type="number"
                                        inputMode="decimal"
                                        step="1"
                                        min="0"
                                        max="100"
                                        value={currentCommission}
                                        onChange={(e) => updateItem(idx, { cost_price: calcCost(it.sale_price, parseFloat(e.target.value) || 0) })}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor={campo("validade")}>Validade</Label>
                                    <Input
                                        id={campo("validade")}
                                        inputMode="numeric"
                                        placeholder="MM/AAAA"
                                        value={it.expiration_date ?? ""}
                                        maxLength={7}
                                        onChange={(e) => {
                                            let val = e.target.value.replace(/\D/g, "");
                                            if (val.length > 2) val = val.substring(0, 2) + "/" + val.substring(2, 6);
                                            updateItem(idx, { expiration_date: val || null });
                                        }}
                                    />
                                </div>
                            </div>
                        </div>
                    );
                })}
            </SectionCard>
        </Page>
    );
}

interface BrandLite { id: string; name: string }

interface BrandComboboxProps {
    id: string;
    value: string | undefined;
    label: string;
    brands: BrandLite[];
    onSelect: (b: BrandLite) => void;
    onCreate: (name: string) => Promise<void> | void;
}

/** Escolha da marca de um produto da lista, com busca e a opção de criar a que faltar. */
function BrandCombobox({ id, value, label, brands, onSelect, onCreate }: BrandComboboxProps) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");

    const exactMatch = brands.find((b) => b.name.toLowerCase() === search.toLowerCase());

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button id={id} type="button" variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between rounded-lg border-input bg-card px-3 font-normal">
                    <span className={cn("truncate", !label && "text-muted-foreground")}>{label || "Escolher marca"}</span>
                    <ChevronsUpDown className="opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] min-w-60 p-0" align="start">
                <Command>
                    <CommandInput placeholder="Buscar marca" value={search} onValueChange={setSearch} />
                    <CommandList>
                        <CommandEmpty className="p-1">
                            {search.trim() && !exactMatch ? (
                                <button
                                    type="button"
                                    className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm transition-colors hover:bg-muted active:bg-border"
                                    onClick={async () => {
                                        await onCreate(search.trim());
                                        setSearch("");
                                        setOpen(false);
                                    }}
                                >
                                    Criar a marca "{search.trim()}"
                                </button>
                            ) : <span className="block px-3 py-2 text-sm text-muted-foreground">Nenhuma marca encontrada</span>}
                        </CommandEmpty>
                        <CommandGroup>
                            {brands.map((b) => (
                                <CommandItem key={b.id} value={b.name} onSelect={() => { onSelect(b); setOpen(false); }}>
                                    <Check className={cn("mr-2 h-4 w-4", value === b.id ? "opacity-100" : "opacity-0")} />
                                    {b.name}
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}
