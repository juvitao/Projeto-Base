import { useState, useEffect, useMemo } from "react";
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
    Plus,
    Trash2,
    Loader2,
    Search,
    ShoppingCart,
} from "lucide-react";
import { formatBRL } from "@/lib/financial-utils";
import { useInventory, type ItemDeEstoque } from "@/hooks/useInventory";
import { ClientPicker } from "@/components/shared/ClientPicker";
import { Textarea } from "@/components/ui/textarea";
import { useSaleActions } from "@/hooks/useSales";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import type { Client } from "@/hooks/useClients";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { LoadError } from "@/components/shared/LoadError";
import { addDays, brazilDayToTimestamp, getTodayStringInBrazil } from "@/lib/dateUtils";
import { saleSchema } from "@/lib/schemas/sale";
import { primeiraMensagem } from "@/lib/schemas/common";

interface CartItem {
    id: string;
    inventory_id: string | null;
    name: string;
    quantity: number;
    unit_price: number;
    max_qty: number;
}

interface Installment {
    amount: number;
    due_date: string;
}

interface Props {
    open: boolean;
    onClose: () => void;
}

const PAYMENT_OPTIONS = [
    { value: "dinheiro", label: "Dinheiro" },
    { value: "pix", label: "Pix" },
    { value: "debito", label: "Débito" },
    { value: "credito", label: "Crédito" },
    { value: "fiado", label: "Fiado" },
];

const FORMAS_DA_ENTRADA = PAYMENT_OPTIONS.filter((p) => p.value !== "fiado");

let itemIdCounter = 0;

export function SaleFormSheet({ open, onClose }: Props) {
    const { toast } = useToast();
    const { createSale } = useSaleActions();
    // Client
    const [selectedClient, setSelectedClient] = useState<Client | null>(null);

    // Cart
    const [cartItems, setCartItems] = useState<CartItem[]>([]);
    const [productQuery, setProductQuery] = useState("");
    const { inventory, error: inventoryError, refetch: refetchInventory } = useInventory();
    const availableInventory = inventory.filter(i => i.quantity > 0 && !i.archived_at);

    // Payment
    const [paymentMethod, setPaymentMethod] = useState("dinheiro");
    const [saleDate, setSaleDate] = useState(getTodayStringInBrazil);
    const [discount, setDiscount] = useState<number | null>(null);

    // Installments
    const [numInstallments, setNumInstallments] = useState(2);
    const [downPayment, setDownPayment] = useState<number | null>(null);
    const [downPaymentMethod, setDownPaymentMethod] = useState("dinheiro");
    const [notes, setNotes] = useState("");
    const [firstInstallmentDate, setFirstInstallmentDate] = useState("");
    const [installments, setInstallments] = useState<Installment[]>([]);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    // Init
    useEffect(() => {
        if (open) {
            setSelectedClient(null);
            setCartItems([]);
            setPaymentMethod("dinheiro");
            setSaleDate(getTodayStringInBrazil());
            setDiscount(null);
            setNumInstallments(2);
            setDownPayment(null);
            setDownPaymentMethod("dinheiro");
            setNotes("");
            setFirstInstallmentDate("");
            setInstallments([]);
            setFormError(null);
        }
    }, [open]);

    // Filtered inventory for product search
    const filteredInventory = productQuery.length >= 2
        ? availableInventory.filter(i => i.product_name.toLowerCase().includes(productQuery.toLowerCase()))
        : [];

    // Totals
    const subtotal = useMemo(
        () => cartItems.reduce((sum, i) => sum + i.quantity * i.unit_price, 0),
        [cartItems]
    );
    const discountNum = discount ?? 0;
    const downPaymentNum = downPayment ?? 0;
    const total = Math.max(0, subtotal - discountNum);

    // Generate installments when fiado settings change
    useEffect(() => {
        if (paymentMethod !== "fiado" || !firstInstallmentDate || numInstallments < 1) {
            setInstallments([]);
            return;
        }
        const remaining = total - downPaymentNum;
        if (remaining <= 0) {
            setInstallments([]);
            return;
        }
        const perInstallment = Math.round((remaining / numInstallments) * 100) / 100;
        const newInstallments: Installment[] = [];
        for (let i = 0; i < numInstallments; i++) {
            const isLast = i === numInstallments - 1;
            newInstallments.push({
                amount: isLast ? Math.round((remaining - perInstallment * (numInstallments - 1)) * 100) / 100 : perInstallment,
                due_date: addDays(firstInstallmentDate, i * 30),
            });
        }
        setInstallments(newInstallments);
    }, [paymentMethod, numInstallments, downPaymentNum, firstInstallmentDate, total]);

    const installmentsTotal = installments.reduce((s, i) => s + i.amount, 0) + downPaymentNum;
    const installmentsMatch = paymentMethod !== "fiado" || Math.abs(installmentsTotal - total) < 0.02;

    // Cart actions
    const addCartItem = (invItem?: ItemDeEstoque) => {
        setCartItems((prev) => [
            ...prev,
            {
                id: String(++itemIdCounter),
                inventory_id: invItem?.id ?? null,
                name: invItem?.product_name ?? "",
                quantity: 1,
                unit_price: invItem?.sale_price ?? 0,
                max_qty: invItem?.quantity ?? 999,
            },
        ]);
        setProductQuery("");
    };

    const updateCartItem = (id: string, field: keyof CartItem, value: string | number) => {
        setCartItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
        );
    };

    const removeCartItem = (id: string) => {
        setCartItems((prev) => prev.filter((item) => item.id !== id));
    };

    // Submit
    const canSubmit = selectedClient && cartItems.length > 0 && total > 0 && installmentsMatch;

    const handleSubmit = async () => {
        if (!canSubmit || !selectedClient) return;

        const semEstoque = cartItems.find((i) => i.inventory_id && i.quantity > i.max_qty);
        if (semEstoque) {
            setFormError(`Não tem estoque suficiente de ${semEstoque.name}: só ${semEstoque.max_qty === 1 ? "resta 1" : `restam ${semEstoque.max_qty}`}.`);
            return;
        }

        const isFiado = paymentMethod === "fiado";
        const parsed = saleSchema.safeParse({
            client_id: selectedClient.id,
            sale_date: brazilDayToTimestamp(saleDate),
            payment_method: paymentMethod,
            discount: discountNum,
            items: cartItems.map((i) => ({
                inventory_id: i.inventory_id,
                name: i.name,
                quantity: i.quantity,
                unit_price: i.unit_price,
                needs_ordering: !i.inventory_id,
            })),
            installments: isFiado ? installments : [],
            down_payment: isFiado ? downPaymentNum : 0,
            down_payment_method: isFiado && downPaymentNum > 0 ? downPaymentMethod : null,
            notes: notes.trim() || null,
        });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }

        setFormError(null);
        setIsSubmitting(true);
        try {
            // Estoque, caixa e parcelas são gravados pela RPC da venda, de uma vez só.
            await createSale(parsed.data);
            toast({ title: "Venda registrada" });
            onClose();
        } catch (err) {
            toast({ title: "A venda não foi registrada", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
                <SheetContent className="w-full sm:max-w-lg p-0 flex flex-col overflow-hidden">
                    <SheetHeader className="px-5 py-4 border-b bg-muted/30">
                        <SheetTitle className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
                            <ShoppingCart className="h-5 w-5 text-primary" /> Nova venda
                        </SheetTitle>
                    </SheetHeader>

                    <ScrollArea className="flex-1">
                        <div className="p-4 sm:p-5 space-y-6 pb-48">
                            {/* ==================== CLIENTE ==================== */}
                            <section>
                                <ClientPicker value={selectedClient} onChange={setSelectedClient} useExistingLabel="Usar esta cliente na venda" />
                            </section>

                            <Separator />

                            {/* ==================== CARRINHO ==================== */}
                            <section className="space-y-3">
                                <Label className="text-sm font-semibold">Produtos</Label>
                                {inventoryError && <LoadError what="o estoque" message={inventoryError} onRetry={refetchInventory} />}

                                {cartItems.map((item) => (
                                    <div key={item.id} className="flex gap-2 items-start bg-muted/30 p-3 rounded-lg">
                                        <div className="flex-1 space-y-2">
                                            <Input
                                                placeholder="Nome do produto"
                                                value={item.name}
                                                onChange={(e) => updateCartItem(item.id, "name", e.target.value)}
                                            />
                                            <div className="grid grid-cols-3 gap-2">
                                                <div>
                                                    <Label className="text-caption text-muted-foreground">Qtd</Label>
                                                    <Input
                                                        type="number"
                                                        min="1"
                                                        value={item.quantity}
                                                        onChange={(e) => updateCartItem(item.id, "quantity", parseInt(e.target.value) || 1)}
                                                    />
                                                </div>
                                                <div>
                                                    <Label className="text-caption text-muted-foreground">Valor de cada</Label>
                                                    <MoneyInput
                                                        value={item.unit_price || null}
                                                        onChange={(v) => updateCartItem(item.id, "unit_price", v ?? 0)}
                                                    />
                                                </div>
                                                <div>
                                                    <Label className="text-caption text-muted-foreground">Subtotal</Label>
                                                    <div className="flex h-12 items-center text-base font-medium tabular-nums">
                                                        {formatBRL(item.quantity * item.unit_price)}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                        <Button type="button" variant="ghost" size="icon" className="text-destructive-text shrink-0 hover:bg-muted" title="Tirar da venda" aria-label={`Tirar ${item.name || "produto"} da venda`} onClick={() => removeCartItem(item.id)}>
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                ))}

                                {/* Add from inventory */}
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Buscar no seu estoque..."
                                        value={productQuery}
                                        onChange={(e) => setProductQuery(e.target.value)}
                                        className="pl-9"
                                    />
                                    {productQuery.length >= 2 && (
                                        <div className="absolute z-50 top-full left-0 right-0 mt-1.5 bg-popover border border-border/50 rounded-xl shadow-xl max-h-52 overflow-auto p-1 flex flex-col">
                                            {filteredInventory.map((inv) => (
                                                <button
                                                    key={inv.id}
                                                    className="w-full text-left px-3 py-2.5 hover:bg-primary-soft rounded-lg text-sm transition-colors flex items-center justify-between gap-2"
                                                    onClick={() => addCartItem(inv)}
                                                >
                                                    <div className="min-w-0">
                                                        <span className="font-medium block truncate">{inv.product_name}</span>
                                                        <span className="text-caption text-muted-foreground">
                                                            {inv.brand_name}
                                                        </span>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                        <span className="text-caption font-semibold text-primary block">{formatBRL(inv.sale_price)}</span>
                                                        <span className="text-caption text-muted-foreground">{inv.quantity} disp.</span>
                                                    </div>
                                                </button>
                                            ))}
                                            <button
                                                className={`w-full text-left px-3 py-2.5 hover:bg-primary-soft rounded-lg text-sm transition-colors flex items-center gap-2 font-medium text-primary ${filteredInventory.length > 0 ? "border-t border-border/50 mt-1 pt-2.5 rounded-t-none" : ""}`}
                                                onClick={() => {
                                                    setCartItems((prev) => [
                                                        ...prev,
                                                        {
                                                            id: String(++itemIdCounter),
                                                            inventory_id: null,
                                                            name: productQuery.trim(),
                                                            quantity: 1,
                                                            unit_price: 0,
                                                            max_qty: 999,
                                                        },
                                                    ]);
                                                    setProductQuery("");
                                                }}
                                            >
                                                <Plus className="w-4 h-4 shrink-0" />
                                                <span className="truncate">Adicionar "{productQuery}" (Sem Estoque)</span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </section>

                            <Separator />

                            {/* ==================== TOTAIS ==================== */}
                            <section className="space-y-2">
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">Subtotal</span>
                                    <span>{formatBRL(subtotal)}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Label className="text-sm text-muted-foreground shrink-0">Desconto</Label>
                                    <MoneyInput value={discount} onChange={setDiscount} className="w-28 ml-auto" />
                                </div>
                                <div className="flex justify-between text-lg font-semibold">
                                    <span>Total</span>
                                    <span className="text-primary">{formatBRL(total)}</span>
                                </div>
                            </section>

                            <Separator />

                            {/* ==================== PAGAMENTO ==================== */}
                            <section className="space-y-3">
                                <Label className="text-sm font-semibold">Pagamento</Label>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <Label className="text-caption text-muted-foreground">Data da venda</Label>
                                        <Input type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-caption text-muted-foreground">Método</Label>
                                        <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {PAYMENT_OPTIONS.map((p) => (
                                                    <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                {/* Fiado: entrada e parcelas */}
                                {paymentMethod === "fiado" && (
                                    <div className="space-y-3 bg-muted/30 p-3 rounded-lg">
                                        <p className="text-caption font-semibold text-warning">Fiado parcelado</p>
                                        <div className="grid grid-cols-3 gap-2">
                                            <div className="space-y-1">
                                                <Label className="text-caption">Parcelas</Label>
                                                <Input
                                                    type="number"
                                                    min="1"
                                                    max="24"
                                                    value={numInstallments}
                                                    onChange={(e) => setNumInstallments(parseInt(e.target.value) || 1)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-caption">Entrada</Label>
                                                <MoneyInput value={downPayment} onChange={setDownPayment} />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-caption">1ª parcela</Label>
                                                <Input
                                                    type="date"
                                                    value={firstInstallmentDate}
                                                    onChange={(e) => setFirstInstallmentDate(e.target.value)}
                                                />
                                            </div>
                                        </div>

                                        {downPaymentNum > 0 && (
                                            <div className="space-y-1">
                                                <Label className="text-caption">Como ela pagou a entrada</Label>
                                                <Select value={downPaymentMethod} onValueChange={setDownPaymentMethod}>
                                                    <SelectTrigger aria-label="Forma de pagamento da entrada">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {FORMAS_DA_ENTRADA.map((p) => (
                                                            <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        )}
                                        {downPaymentNum >= total && total > 0 && (
                                            <p role="alert" className="text-caption text-destructive-text">A entrada precisa ser menor que o total da venda.</p>
                                        )}

                                        {/* Installments list */}
                                        {installments.length > 0 && (
                                            <div className="space-y-2 mt-2">
                                                <p className="text-caption text-muted-foreground">Parcelas combinadas</p>
                                                {downPaymentNum > 0 && (
                                                    <div className="flex justify-between text-caption bg-primary-soft px-2 py-1.5 rounded">
                                                        <span className="text-primary">Entrada</span>
                                                        <span className="font-medium">{formatBRL(downPaymentNum)}</span>
                                                    </div>
                                                )}
                                                {installments.map((inst, i) => (
                                                    <div key={i} className="flex items-center gap-2">
                                                        <span className="text-caption text-muted-foreground w-8 shrink-0">{i + 1}ª</span>
                                                        <Input
                                                            type="date"
                                                            value={inst.due_date}
                                                            onChange={(e) => {
                                                                const updated = [...installments];
                                                                updated[i] = { ...updated[i], due_date: e.target.value };
                                                                setInstallments(updated);
                                                            }}
                                                            className="flex-1"
                                                        />
                                                        <MoneyInput
                                                            value={inst.amount}
                                                            onChange={(v) => {
                                                                const updated = [...installments];
                                                                updated[i] = { ...updated[i], amount: v ?? 0 };
                                                                setInstallments(updated);
                                                            }}
                                                            className="w-24"
                                                        />
                                                    </div>
                                                ))}
                                                <div className={`text-caption font-semibold flex justify-between pt-1 border-t ${installmentsMatch ? "text-primary" : "text-destructive-text"}`}>
                                                    <span>Entrada mais parcelas</span>
                                                    <span>{formatBRL(installmentsTotal)}</span>
                                                </div>
                                                {!installmentsMatch && (
                                                    <p className="text-caption text-destructive-text">A entrada mais as parcelas não fecham com o total da venda ({formatBRL(total)}).</p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="space-y-1">
                                    <Label htmlFor="venda-observacao" className="text-caption text-muted-foreground">Observação</Label>
                                    <Textarea
                                        id="venda-observacao"
                                        placeholder="Ex.: entregar sábado"
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                        rows={2}
                                        maxLength={500}
                                        className="resize-none"
                                    />
                                </div>
                            </section>
                        </div>
                    </ScrollArea>

                    {/* Footer */}
                    <div className="border-t p-4 space-y-2">
                        <Button
                            className="w-full h-11 font-semibold"
                            onClick={handleSubmit}
                            disabled={!canSubmit || isSubmitting}
                        >
                            {isSubmitting ? (
                                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Salvando...</>
                            ) : (
                                <>Finalizar venda · {formatBRL(total)}</>
                            )}
                        </Button>
                        {formError && <p role="alert" className="text-center text-caption text-destructive-text">{formError}</p>}
                        {!installmentsMatch && paymentMethod === "fiado" && (
                            <p className="text-center text-caption text-destructive-text">Ajuste as parcelas para fechar com o total</p>
                        )}
                    </div>
                </SheetContent>
            </Sheet>
        </>
    );
}
