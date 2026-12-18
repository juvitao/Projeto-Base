import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Loader2, Minus, PackagePlus, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatBRL, getPaymentLabel } from "@/lib/financial-utils";
import { useInventory, useInventoryActions, type ItemDeEstoque } from "@/hooks/useInventory";
import { useSaleActions, type Venda } from "@/hooks/useSales";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import { FormSheet } from "@/components/shared/FormSheet";
import { LoadError } from "@/components/shared/LoadError";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { addDays, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { cn } from "@/lib/utils";
import { SugestaoDeEscrita } from "@/components/shared/SugestaoDeEscrita";
import { MargemDoCusto } from "@/components/shared/MargemDoCusto";

interface CartItem {
    id: string;
    inventory_id: string | null;
    name: string;
    quantity: number;
    unit_price: number;
    cost_price: number;
    max_qty: number;
}

interface Installment {
    amount: number;
    due_date: string;
}

interface Props {
    sale: Venda;
    jaRecebido: number;
    onClose: () => void;
    onSaved: () => void;
}

const PAYMENT_OPTIONS = [
    { value: "dinheiro", label: "Dinheiro" },
    { value: "pix", label: "Pix" },
    { value: "debito", label: "Débito" },
    { value: "credito", label: "Crédito" },
    { value: "fiado", label: "Fiado" },
];

const FORMAS_DA_ENTRADA = PAYMENT_OPTIONS.filter((p) => p.value !== "fiado");

const MAX_PARCELAS = 24;

const CLASSE_DO_LINK = "flex min-h-11 items-center gap-1 rounded-full px-1 text-sm font-medium text-primary transition-opacity hover:opacity-80 active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

let itemIdCounter = 10000;

function Opcoes({ label, options, value, onChange }: { label: string; options: typeof PAYMENT_OPTIONS; value: string; onChange: (v: string) => void }) {
    return (
        <div role="group" aria-label={label} className="grid grid-cols-2 gap-2">
            {options.map((o, i) => (
                <button
                    key={o.value}
                    type="button"
                    aria-pressed={value === o.value}
                    onClick={() => onChange(o.value)}
                    className={cn(
                        "h-12 rounded-lg border text-base font-medium transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        value === o.value ? "border-primary bg-primary-soft text-primary-soft-foreground" : "border-border bg-card hover:bg-muted",
                        options.length % 2 === 1 && i === options.length - 1 && "col-span-2",
                    )}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}

function Contador({ label, value, min, max, onChange, onRemove }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; onRemove?: () => void }) {
    const noMinimo = value <= min;
    return (
        <div role="group" aria-label={label} className="flex items-center gap-1">
            {noMinimo && onRemove ? (
                <Button type="button" variant="outline" size="icon" aria-label="Tirar da venda" className="text-destructive-text" onClick={onRemove}>
                    <Trash2 />
                </Button>
            ) : (
                <Button type="button" variant="outline" size="icon" aria-label="Diminuir" disabled={noMinimo} onClick={() => onChange(value - 1)}>
                    <Minus />
                </Button>
            )}
            <span aria-live="polite" className="w-10 text-center text-base font-semibold tabular-nums">{value}</span>
            <Button type="button" variant="outline" size="icon" aria-label="Aumentar" disabled={value >= max} onClick={() => onChange(value + 1)}>
                <Plus />
            </Button>
        </div>
    );
}

function Secao({ titulo, children }: { titulo?: string; children: React.ReactNode }) {
    return (
        <section className="space-y-3 border-t border-border pt-4 first:border-t-0 first:pt-0">
            {titulo && <h3 className="text-base font-semibold">{titulo}</h3>}
            {children}
        </section>
    );
}

export function EditSaleSheet({ sale, jaRecebido, onClose, onSaved }: Props) {
    const { toast } = useToast();
    const { editSale } = useSaleActions();
    const { inventory, error: inventoryError, refetch: refetchInventory } = useInventory();
    const { quickAdd } = useInventoryActions();
    const nomesDoEstoque = useMemo(() => inventory.map((i) => i.product_name), [inventory]);
    const availableInventory = inventory.filter(i => i.quantity > 0 && !i.archived_at);

    const [cartItems, setCartItems] = useState<CartItem[]>([]);
    const [productQuery, setProductQuery] = useState("");
    const [cadastroAberto, setCadastroAberto] = useState(false);
    const [novo, setNovo] = useState<{ name: string; quantity: number; sale_price: number | null; cost_price: number | null }>({ name: "", quantity: 1, sale_price: null, cost_price: null });

    const [paymentMethod, setPaymentMethod] = useState(sale.payment_method);
    const [discount, setDiscount] = useState<number | null>(sale.discount || null);
    const [descontoAberto, setDescontoAberto] = useState(sale.discount > 0);

    const [numInstallments, setNumInstallments] = useState(2);
    const [downPayment, setDownPayment] = useState<number | null>(null);
    const [downPaymentMethod, setDownPaymentMethod] = useState("dinheiro");
    const [notes, setNotes] = useState(sale.notes ?? "");
    const [firstInstallmentDate, setFirstInstallmentDate] = useState("");
    const [installments, setInstallments] = useState<Installment[]>([]);
    const [datasAbertas, setDatasAbertas] = useState(false);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    useEffect(() => {
        setCartItems(
            sale.items.map((item) => {
                const inv = inventory.find((i) => i.id === item.inventory_id);
                return {
                    id: String(++itemIdCounter),
                    inventory_id: item.inventory_id,
                    name: item.name,
                    quantity: item.quantity,
                    unit_price: item.unit_price,
                    cost_price: item.cost_price,
                    max_qty: inv ? inv.quantity + item.quantity : 999,
                };
            })
        );
    }, [sale.items, inventory]);

    const termo = productQuery.trim().toLowerCase();
    const filteredInventory = termo.length >= 2
        ? availableInventory.filter(i =>
            i.product_name.toLowerCase().includes(termo) &&
            !cartItems.some((c) => c.inventory_id === i.id)
        )
        : [];

    const subtotal = useMemo(
        () => cartItems.reduce((sum, i) => sum + i.quantity * i.unit_price, 0),
        [cartItems]
    );
    const discountNum = discount ?? 0;
    const downPaymentNum = downPayment ?? 0;
    const total = Math.max(0, subtotal - discountNum);
    const saldo = total - jaRecebido - downPaymentNum;

    useEffect(() => {
        if (paymentMethod !== "fiado" || !firstInstallmentDate || numInstallments < 1) {
            setInstallments([]);
            return;
        }
        const remaining = Math.max(0, saldo);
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
    }, [paymentMethod, numInstallments, firstInstallmentDate, saldo]);

    const installmentsTotal = installments.reduce((s, i) => s + i.amount, 0) + downPaymentNum + jaRecebido;
    const installmentsMatch = paymentMethod !== "fiado" || saldo <= 0 || Math.abs(installmentsTotal - total) < 0.02;

    const addCartItem = (invItem: ItemDeEstoque | null) => {
        setCartItems((prev) => {
            if (invItem && prev.some((i) => i.inventory_id === invItem.id)) {
                return prev.map((i) => (i.inventory_id === invItem.id ? { ...i, quantity: Math.min(i.quantity + 1, i.max_qty) } : i));
            }
            return [
                ...prev,
                {
                    id: String(++itemIdCounter),
                    inventory_id: invItem?.id ?? null,
                    name: invItem?.product_name ?? productQuery.trim(),
                    quantity: 1,
                    unit_price: invItem?.sale_price ?? 0,
                    cost_price: 0,
                    max_qty: invItem?.quantity ?? 999,
                },
            ];
        });
        setProductQuery("");
    };

    const abrirCadastro = () => {
        setNovo({ name: productQuery.trim(), quantity: 1, sale_price: null, cost_price: null });
        setCadastroAberto(true);
        setProductQuery("");
    };

    const cadastrarEVender = async () => {
        const nome = novo.name.trim();
        if (nome.length < 2) { toast({ title: "Digite o nome do produto.", variant: "destructive" }); return; }
        if (!novo.sale_price || novo.sale_price <= 0) { toast({ title: "Informe o preço de venda.", variant: "destructive" }); return; }
        try {
            const item = await quickAdd.mutateAsync({ name: nome, quantity: novo.quantity, sale_price: novo.sale_price, cost_price: novo.cost_price ?? 0 });
            setCadastroAberto(false);
            addCartItem(item);
            toast({ title: "Produto no estoque", description: `${nome}: ${item.quantity} no estoque, 1 já na venda.` });
        } catch (err) {
            toast({ title: "O produto não foi cadastrado", description: traduzErro(err), variant: "destructive" });
        }
    };

    const updateCartItem = (id: string, field: "quantity" | "unit_price" | "cost_price", value: number) => {
        setCartItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
        );
    };

    const removeCartItem = (id: string) => {
        setCartItems((prev) => prev.filter((item) => item.id !== id));
    };

    const mudarParcela = (indice: number, mudanca: Partial<Installment>) => {
        setInstallments((atuais) => atuais.map((p, i) => (i === indice ? { ...p, ...mudanca } : p)));
    };

    const canSubmit = cartItems.length > 0 && total > 0 && installmentsMatch;

    const oQueFalta = cartItems.length === 0
        ? "Escolha o que ela levou."
        : total <= 0
            ? "Ponha o valor do produto."
            : paymentMethod === "fiado" && saldo > 0 && !firstInstallmentDate
                ? "Escolha o primeiro vencimento das parcelas."
                : !installmentsMatch
                    ? "A entrada mais as parcelas não fecham com o total."
                    : null;

    const handleSubmit = async () => {
        if (!canSubmit) return;

        const semEstoque = cartItems.find((i) => i.inventory_id && i.quantity > i.max_qty);
        if (semEstoque) {
            setFormError(`Não tem estoque suficiente de ${semEstoque.name}.`);
            return;
        }

        const isFiado = paymentMethod === "fiado";

        setFormError(null);
        setIsSubmitting(true);
        try {
            await editSale({
                saleId: sale.id,
                items: cartItems.map((i) => ({
                    inventory_id: i.inventory_id,
                    name: i.name,
                    quantity: i.quantity,
                    unit_price: i.unit_price,
                    cost_price: i.cost_price,
                })),
                payment_method: paymentMethod,
                discount: discountNum,
                installments: isFiado && saldo > 0 ? installments : undefined,
                down_payment: isFiado ? downPaymentNum : 0,
                down_payment_method: isFiado && downPaymentNum > 0 ? downPaymentMethod : undefined,
                notes: notes.trim() || undefined,
            });
            toast({ title: "Venda editada", description: `Venda #${sale.display_id} atualizada.` });
            onSaved();
        } catch (err) {
            toast({ title: "A venda não foi editada", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    const primeira = installments[0];
    const parcelasIguais = installments.every((p) => Math.abs(p.amount - (primeira?.amount ?? 0)) < 0.02);

    return (
        <FormSheet
            open
            onClose={onClose}
            busy={isSubmitting}
            title={`Editar venda #${sale.display_id}`}
            data-testid="editar-venda"
            footer={
                <>
                    {(formError || oQueFalta) && (
                        <p role={formError ? "alert" : undefined} className={cn("text-center text-sm", formError ? "text-destructive-text" : "text-muted-foreground")}>
                            {formError ?? oQueFalta}
                        </p>
                    )}
                    <Button type="button" onClick={handleSubmit} disabled={!canSubmit || isSubmitting}>
                        {isSubmitting && <Loader2 className="animate-spin" />}
                        {isSubmitting ? "Salvando..." : `Salvar venda de ${formatBRL(total)}`}
                    </Button>
                </>
            }
        >
            {jaRecebido > 0 && (
                <div className="rounded-lg border border-border bg-muted/60 p-3 text-sm">
                    <p>Já recebido: <strong className="tabular-nums">{formatBRL(jaRecebido)}</strong></p>
                    {saldo !== 0 && paymentMethod !== "fiado" && (
                        <p className="text-muted-foreground">
                            {saldo > 0
                                ? `Falta receber ${formatBRL(saldo)} (entra no caixa ao salvar)`
                                : `Sobram ${formatBRL(Math.abs(saldo))} (crédito devolvido ao salvar)`}
                        </p>
                    )}
                </div>
            )}

            <Secao titulo="O que levou">
                {inventoryError && <LoadError what="o estoque" message={inventoryError} onRetry={refetchInventory} />}

                {cartItems.map((item) => (
                    <div key={item.id} data-testid="item-da-venda" className="space-y-3 rounded-lg border border-border bg-card p-3">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="break-words text-base font-medium">{item.name}</p>
                                <p className="text-sm text-muted-foreground">
                                    {item.inventory_id ? `${item.max_qty} no estoque (contando o que estava na venda)` : item.cost_price > 0 ? "Fora do estoque" : "Fora do estoque"}
                                </p>
                            </div>
                            <p className="shrink-0 text-base font-semibold tabular-nums">{formatBRL(item.quantity * item.unit_price)}</p>
                        </div>
                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <Contador
                                label={`Quantidade de ${item.name}`}
                                value={item.quantity}
                                min={1}
                                max={item.max_qty}
                                onChange={(v) => updateCartItem(item.id, "quantity", v)}
                                onRemove={() => removeCartItem(item.id)}
                            />
                            {!item.inventory_id && (
                                <div className="w-32 space-y-1">
                                    <Label htmlFor={`custo-${item.id}`} className="text-caption text-muted-foreground">Você pagou em cada</Label>
                                    <MoneyInput
                                        id={`custo-${item.id}`}
                                        value={item.cost_price || null}
                                        onChange={(v) => updateCartItem(item.id, "cost_price", v ?? 0)}
                                        placeholder="Opcional"
                                    />
                                </div>
                            )}
                            <div className="w-32 space-y-1">
                                <Label htmlFor={`valor-${item.id}`} className="text-caption text-muted-foreground">Valor de cada</Label>
                                <MoneyInput
                                    id={`valor-${item.id}`}
                                    value={item.unit_price || null}
                                    onChange={(v) => updateCartItem(item.id, "unit_price", v ?? 0)}
                                />
                            </div>
                        </div>
                        {!item.inventory_id && (
                            <MargemDoCusto id={`margem-${item.id}`} preco={item.unit_price || null} custo={item.cost_price || null} onCusto={(v) => updateCartItem(item.id, "cost_price", v)} />
                        )}
                    </div>
                ))}

                <div className="space-y-2">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                        <Input
                            aria-label="Nome do produto"
                            placeholder="Buscar outro produto"
                            value={productQuery}
                            onChange={(e) => setProductQuery(e.target.value)}
                            className="pl-10"
                            autoComplete="off"
                        />
                    </div>
                    {productQuery && (
                        <SugestaoDeEscrita texto={productQuery} nomesConhecidos={nomesDoEstoque} onUsar={setProductQuery} />
                    )}
                    {termo.length >= 2 && (
                        <div data-testid="produtos-achados" className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
                            {filteredInventory.map((inv) => (
                                <button
                                    key={inv.id}
                                    type="button"
                                    className="flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                                    onClick={() => addCartItem(inv)}
                                >
                                    <span className="min-w-0">
                                        <span className="block break-words text-base font-medium">{inv.product_name}</span>
                                        {inv.brand_name && <span className="block text-sm text-muted-foreground">{inv.brand_name}</span>}
                                    </span>
                                    <span className="shrink-0 text-right">
                                        <span className="block text-base font-semibold tabular-nums">{formatBRL(inv.sale_price)}</span>
                                        <span className="block text-sm text-muted-foreground tabular-nums">{inv.quantity} no estoque</span>
                                    </span>
                                </button>
                            ))}
                            {filteredInventory.length === 0 && (
                                <p className="px-3 py-3 text-sm text-muted-foreground">Nenhum produto com esse nome no estoque.</p>
                            )}
                            <button
                                type="button"
                                className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-primary transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                                onClick={() => addCartItem(null)}
                            >
                                <Plus className="size-4 shrink-0" aria-hidden />
                                <span className="min-w-0 break-words">Vender "{productQuery.trim()}" sem tirar do estoque</span>
                            </button>
                            <button
                                type="button"
                                className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-primary transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                                onClick={abrirCadastro}
                            >
                                <PackagePlus className="size-4 shrink-0" aria-hidden />
                                <span className="min-w-0 break-words">Cadastrar "{productQuery.trim()}" no estoque e vender</span>
                            </button>
                        </div>
                    )}
                    {cadastroAberto && (
                        <div data-testid="cadastro-rapido" className="space-y-3 rounded-lg border border-primary/40 bg-card p-3">
                            <p className="text-sm font-semibold">Cadastrar no estoque</p>
                            <div className="space-y-1">
                                <Label htmlFor="novo-nome" className="text-caption text-muted-foreground">Nome do produto</Label>
                                <Input id="novo-nome" value={novo.name} onChange={(e) => setNovo((n) => ({ ...n, name: e.target.value }))} autoComplete="off" />
                                <SugestaoDeEscrita texto={novo.name} nomesConhecidos={nomesDoEstoque} onUsar={(v) => setNovo((n) => ({ ...n, name: v }))} />
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-sm font-medium">Quantos você tem</p>
                                <Contador label="Quantos você tem" value={novo.quantity} min={1} max={999} onChange={(v) => setNovo((n) => ({ ...n, quantity: v }))} />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <Label htmlFor="novo-preco" className="text-caption text-muted-foreground">Preço de venda</Label>
                                    <MoneyInput id="novo-preco" value={novo.sale_price} onChange={(v) => setNovo((n) => ({ ...n, sale_price: v }))} />
                                </div>
                                <div className="space-y-1">
                                    <Label htmlFor="novo-custo" className="text-caption text-muted-foreground">Você pagou em cada</Label>
                                    <MoneyInput id="novo-custo" value={novo.cost_price} onChange={(v) => setNovo((n) => ({ ...n, cost_price: v }))} placeholder="Opcional" />
                                </div>
                            </div>
                            <MargemDoCusto id="novo-margem" preco={novo.sale_price} custo={novo.cost_price} onCusto={(v) => setNovo((n) => ({ ...n, cost_price: v }))} />
                            <div className="flex gap-2">
                                <Button type="button" variant="outline" className="flex-1" onClick={() => setCadastroAberto(false)} disabled={quickAdd.isPending}>Cancelar</Button>
                                <Button type="button" className="flex-1" onClick={cadastrarEVender} disabled={quickAdd.isPending}>
                                    {quickAdd.isPending && <Loader2 className="animate-spin" />}
                                    Cadastrar e pôr na venda
                                </Button>
                            </div>
                        </div>
                    )}
                </div>

                {cartItems.length > 0 && (
                    descontoAberto || discountNum > 0 ? (
                        <div className="space-y-1.5">
                            <Label htmlFor="venda-desconto" className="text-sm font-medium">Desconto</Label>
                            <MoneyInput id="venda-desconto" value={discount} onChange={setDiscount} />
                            <p className="text-caption text-muted-foreground tabular-nums">Sem desconto: {formatBRL(subtotal)}</p>
                        </div>
                    ) : (
                        <button type="button" className={CLASSE_DO_LINK} onClick={() => setDescontoAberto(true)}>Dar desconto</button>
                    )
                )}
            </Secao>

            <Secao titulo="Como vai pagar">
                <Opcoes label="Forma de pagamento" options={PAYMENT_OPTIONS} value={paymentMethod} onChange={setPaymentMethod} />

                {paymentMethod === "fiado" && saldo > 0 && (
                    <div className="space-y-4 rounded-lg border border-border bg-card p-3">
                        <p className="text-sm text-muted-foreground">
                            Falta parcelar: <strong className="tabular-nums">{formatBRL(saldo)}</strong>
                            {jaRecebido > 0 && ` (total ${formatBRL(total)} menos ${formatBRL(jaRecebido)} já recebido${downPaymentNum > 0 ? ` e ${formatBRL(downPaymentNum)} de entrada` : ""})`}
                        </p>

                        <div className="space-y-1.5">
                            <Label htmlFor="edit-entrada" className="text-sm font-medium">Entrada (opcional)</Label>
                            <MoneyInput id="edit-entrada" value={downPayment} onChange={setDownPayment} />
                        </div>
                        {downPaymentNum > 0 && (
                            <div className="space-y-1.5">
                                <p className="text-sm font-medium">Como ela pagou a entrada</p>
                                <Opcoes label="Forma de pagamento da entrada" options={FORMAS_DA_ENTRADA} value={downPaymentMethod} onChange={setDownPaymentMethod} />
                            </div>
                        )}
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="text-sm font-medium">Em quantas vezes</p>
                                {saldo > 0 && (
                                    <p className="text-sm text-primary tabular-nums">
                                        {numInstallments}x de {formatBRL(Math.round((Math.max(0, saldo) / numInstallments) * 100) / 100)}
                                    </p>
                                )}
                            </div>
                            <Contador label="Em quantas vezes" value={numInstallments} min={1} max={MAX_PARCELAS} onChange={setNumInstallments} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="edit-primeiro-vencimento" className="text-sm font-medium">Primeiro vencimento</Label>
                            <Input id="edit-primeiro-vencimento" type="date" value={firstInstallmentDate} onChange={(e) => setFirstInstallmentDate(e.target.value)} />
                        </div>

                        {primeira && (
                            <div className="space-y-2 border-t border-border pt-3">
                                <p className="text-base font-medium">
                                    {installments.length === 1
                                        ? `1 parcela de ${formatBRL(primeira.amount)} para ${formatDateBR(primeira.due_date)}`
                                        : parcelasIguais
                                            ? `${installments.length} parcelas de ${formatBRL(primeira.amount)}, a primeira em ${formatDateBR(primeira.due_date)}`
                                            : `${installments.length} parcelas, a primeira de ${formatBRL(primeira.amount)} em ${formatDateBR(primeira.due_date)}`}
                                </p>
                                <button type="button" className={CLASSE_DO_LINK} aria-expanded={datasAbertas} onClick={() => setDatasAbertas((v) => !v)}>
                                    Mudar datas e valores
                                    <ChevronDown className={cn("size-4 transition-transform", datasAbertas && "rotate-180")} aria-hidden />
                                </button>
                                {datasAbertas && installments.map((inst, i) => (
                                    <div key={i} className="flex items-center gap-2">
                                        <span className="w-6 shrink-0 text-sm text-muted-foreground">{i + 1}a</span>
                                        <Input
                                            type="date"
                                            aria-label={`Vencimento da ${i + 1}a parcela`}
                                            value={inst.due_date}
                                            onChange={(e) => mudarParcela(i, { due_date: e.target.value })}
                                            className="min-w-0 flex-1"
                                        />
                                        <MoneyInput
                                            aria-label={`Valor da ${i + 1}a parcela`}
                                            value={inst.amount}
                                            onChange={(v) => mudarParcela(i, { amount: v ?? 0 })}
                                            className="w-28 shrink-0"
                                        />
                                    </div>
                                ))}
                                {!installmentsMatch && (
                                    <p role="alert" className="text-caption text-destructive-text">
                                        Já recebido + entrada + parcelas somam {formatBRL(installmentsTotal)}, e a venda é de {formatBRL(total)}.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {paymentMethod === "fiado" && saldo <= 0 && (
                    <p className="text-sm text-muted-foreground">Já foi recebido {formatBRL(jaRecebido)}, que cobre o total. Nenhuma parcela necessária.</p>
                )}
            </Secao>

            <Secao titulo="Anotação">
                <Textarea
                    id="edit-observacao"
                    placeholder="Ex.: entregar sábado"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    maxLength={500}
                    className="resize-none"
                />
            </Secao>
        </FormSheet>
    );
}
