import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, Loader2, MessageCircle, Minus, PackagePlus, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatBRL } from "@/lib/financial-utils";
import { useInventory, useInventoryActions, type ItemDeEstoque } from "@/hooks/useInventory";
import { useSaleActions } from "@/hooks/useSales";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import type { Client } from "@/hooks/useClients";
import { ClientPicker } from "@/components/shared/ClientPicker";
import { FormSheet } from "@/components/shared/FormSheet";
import { LoadError } from "@/components/shared/LoadError";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { addDays, brazilDayToTimestamp, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { saleSchema } from "@/lib/schemas/sale";
import { primeiraMensagem } from "@/lib/schemas/common";
import { cn } from "@/lib/utils";
import { SugestaoDeEscrita } from "@/components/shared/SugestaoDeEscrita";
import { linkWhatsApp, mensagemDaVenda } from "@/lib/whatsapp";

interface CartItem {
    id: string;
    inventory_id: string | null;
    name: string;
    quantity: number;
    unit_price: number;
    /** Só para produto fora do estoque: quanto ela pagou em cada (0 = não sabe ainda). */
    cost_price: number;
    /** Margem dela sobre o preço de venda (%), quando não sabe o custo: o custo sai do preço. */
    margem: number | null;
    max_qty: number;
}

interface Installment {
    amount: number;
    due_date: string;
}

interface Props {
    open: boolean;
    onClose: () => void;
    /** Cliente já escolhida, quando a venda começa pela ficha dela. */
    initialClient?: Client | null;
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

let itemIdCounter = 0;

/** Margem sobre a venda: vendeu 100 com 30% de margem, pagou 70. */
const custoPelaMargem = (preco: number, margem: number) => Math.round(preco * (1 - margem / 100) * 100) / 100;

/** Escolha única em botões grandes, no lugar de select: todas as opções ficam à vista. */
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

/** Menos, número e mais, com botões de 44 px. No mínimo, o menos vira "tirar" quando há `onRemove`. */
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

/** Folha da venda: quem comprou, o que levou e como vai pagar, com um botão só no fim, que mostra o total. */
export function SaleFormSheet({ open, onClose, initialClient = null }: Props) {
    const { toast } = useToast();
    const { createSale } = useSaleActions();
    const [selectedClient, setSelectedClient] = useState<Client | null>(null);

    const [cartItems, setCartItems] = useState<CartItem[]>([]);
    const [productQuery, setProductQuery] = useState("");
    const { inventory, error: inventoryError, refetch: refetchInventory } = useInventory();
    const { quickAdd } = useInventoryActions();
    const [cadastroAberto, setCadastroAberto] = useState(false);
    const [novo, setNovo] = useState<{ name: string; quantity: number; sale_price: number | null; cost_price: number | null }>({ name: "", quantity: 1, sale_price: null, cost_price: null });
    const nomesDoEstoque = useMemo(() => inventory.map((i) => i.product_name), [inventory]);
    const availableInventory = inventory.filter(i => i.quantity > 0 && !i.archived_at);

    const [paymentMethod, setPaymentMethod] = useState("dinheiro");
    const [saleDate, setSaleDate] = useState(getTodayStringInBrazil);
    const [discount, setDiscount] = useState<number | null>(null);
    const [descontoAberto, setDescontoAberto] = useState(false);

    const [numInstallments, setNumInstallments] = useState(2);
    const [downPayment, setDownPayment] = useState<number | null>(null);
    const [downPaymentMethod, setDownPaymentMethod] = useState("dinheiro");
    const [notes, setNotes] = useState("");
    const [firstInstallmentDate, setFirstInstallmentDate] = useState("");
    const [installments, setInstallments] = useState<Installment[]>([]);
    const [datasAbertas, setDatasAbertas] = useState(false);
    const [maisOpcoes, setMaisOpcoes] = useState(false);

    const [isSubmitting, setIsSubmitting] = useState(false);
    /** Depois de salvar: o resumo pronto para mandar no WhatsApp da cliente. */
    const [comprovante, setComprovante] = useState<{ texto: string; link: string | null; nome: string } | null>(null);
    const [formError, setFormError] = useState<string | null>(null);

    // Cada abertura começa limpa
    useEffect(() => {
        if (open) {
            setSelectedClient(initialClient);
            setCartItems([]);
            setProductQuery("");
            setCadastroAberto(false);
            setPaymentMethod("dinheiro");
            setSaleDate(getTodayStringInBrazil());
            setDiscount(null);
            setDescontoAberto(false);
            setNumInstallments(2);
            setDownPayment(null);
            setDownPaymentMethod("dinheiro");
            setNotes("");
            setFirstInstallmentDate("");
            setInstallments([]);
            setDatasAbertas(false);
            setMaisOpcoes(false);
            setFormError(null);
            setComprovante(null);
        }
    }, [open, initialClient]);

    const termo = productQuery.trim().toLowerCase();
    const filteredInventory = termo.length >= 2
        ? availableInventory.filter(i => i.product_name.toLowerCase().includes(termo))
        : [];

    const subtotal = useMemo(
        () => cartItems.reduce((sum, i) => sum + i.quantity * i.unit_price, 0),
        [cartItems]
    );
    const discountNum = discount ?? 0;
    const downPaymentNum = downPayment ?? 0;
    const total = Math.max(0, subtotal - discountNum);

    // As parcelas são refeitas sempre que muda o total, a entrada, a quantidade ou o primeiro vencimento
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

    /** Produto do estoque que já está na venda ganha mais uma unidade em vez de uma linha repetida. */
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
                    margem: null,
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
        if (novo.cost_price != null && novo.cost_price < 0) { toast({ title: "O custo não pode ser negativo.", variant: "destructive" }); return; }
        try {
            const item = await quickAdd.mutateAsync({ name: nome, quantity: novo.quantity, sale_price: novo.sale_price, cost_price: novo.cost_price ?? 0 });
            setCadastroAberto(false);
            addCartItem(item);
            toast({ title: "Produto no estoque", description: `${nome}: ${item.quantity} no estoque, 1 já na venda.` });
        } catch (err) {
            toast({ title: "O produto não foi cadastrado", description: traduzErro(err), variant: "destructive" });
        }
    };

    const updateCartItem = (id: string, field: "quantity" | "unit_price" | "cost_price" | "margem", value: number | null) => {
        setCartItems((prev) =>
            prev.map((item) => {
                if (item.id !== id) return item;
                const novo = { ...item, [field]: value ?? (field === "margem" ? null : 0) };
                // Digitou o custo na mão: a margem deixa de valer. Mudou preço ou margem: o custo é refeito.
                if (field === "cost_price") novo.margem = null;
                else if (novo.margem != null) novo.cost_price = custoPelaMargem(novo.unit_price, novo.margem);
                return novo;
            })
        );
    };

    const removeCartItem = (id: string) => {
        setCartItems((prev) => prev.filter((item) => item.id !== id));
    };

    const mudarParcela = (indice: number, mudanca: Partial<Installment>) => {
        setInstallments((atuais) => atuais.map((p, i) => (i === indice ? { ...p, ...mudanca } : p)));
    };

    const canSubmit = selectedClient && cartItems.length > 0 && total > 0 && installmentsMatch;

    // O botão desativado sempre diz o que falta
    const oQueFalta = cartItems.length === 0
        ? "Escolha o que ela levou."
        : total <= 0
            ? "Ponha o valor do produto."
            : !selectedClient
                ? "Escolha quem comprou."
                : paymentMethod === "fiado" && !firstInstallmentDate
                    ? "Escolha o primeiro vencimento do fiado."
                    : !installmentsMatch
                        ? "A entrada mais as parcelas não fecham com o total."
                        : null;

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
                ...(i.inventory_id ? {} : { cost_price: i.cost_price }),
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
            const texto = mensagemDaVenda({
                nome: selectedClient.name,
                data: saleDate,
                itens: cartItems,
                desconto: discountNum,
                total,
                forma: paymentMethod,
                entrada: isFiado ? downPaymentNum : 0,
                formaDaEntrada: isFiado && downPaymentNum > 0 ? downPaymentMethod : null,
                parcelas: isFiado ? installments : [],
            });
            setComprovante({ texto, link: linkWhatsApp(selectedClient.phone, texto), nome: selectedClient.name });
        } catch (err) {
            toast({ title: "A venda não foi registrada", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    const primeira = installments[0];
    const parcelasIguais = installments.every((p) => Math.abs(p.amount - (primeira?.amount ?? 0)) < 0.02);

    if (comprovante) {
        return (
            <FormSheet
                open={open}
                onClose={onClose}
                title="Venda registrada"
                description={`Mande o resumo da compra para ${comprovante.nome}.`}
                data-testid="venda-registrada"
                footer={
                    <>
                        {comprovante.link ? (
                            <Button asChild>
                                <a href={comprovante.link} target="_blank" rel="noopener noreferrer" onClick={() => setTimeout(onClose, 300)}>
                                    <MessageCircle /> Enviar resumo no WhatsApp
                                </a>
                            </Button>
                        ) : (
                            <p className="text-center text-sm text-muted-foreground">Sem WhatsApp válido no cadastro dela. Ponha o número na ficha para mandar da próxima vez.</p>
                        )}
                        <Button type="button" variant="outline" onClick={onClose}>Fechar</Button>
                    </>
                }
            >
                <div className="flex items-center gap-2 text-primary">
                    <CheckCircle2 className="size-5" aria-hidden />
                    <p className="text-base font-medium">Venda salva</p>
                </div>
                <pre data-testid="resumo-whatsapp" className="whitespace-pre-wrap break-words rounded-lg border border-border bg-card p-4 font-sans text-sm leading-relaxed">{comprovante.texto}</pre>
            </FormSheet>
        );
    }

    return (
        <FormSheet
            open={open}
            onClose={onClose}
            busy={isSubmitting}
            title="Nova venda"
            data-testid="nova-venda"
            footer={
                <>
                    {(formError || oQueFalta) && (
                        <p role={formError ? "alert" : undefined} className={cn("text-center text-sm", formError ? "text-destructive-text" : "text-muted-foreground")}>
                            {formError ?? oQueFalta}
                        </p>
                    )}
                    <Button type="button" onClick={handleSubmit} disabled={!canSubmit || isSubmitting}>
                        {isSubmitting && <Loader2 className="animate-spin" />}
                        {isSubmitting ? "Salvando..." : `Concluir venda de ${formatBRL(total)}`}
                    </Button>
                </>
            }
        >
            <Secao>
                <ClientPicker label="Quem comprou" value={selectedClient} onChange={setSelectedClient} useExistingLabel="Usar esta cliente na venda" />
            </Secao>

            <Secao titulo="O que levou">
                {inventoryError && <LoadError what="o estoque" message={inventoryError} onRetry={refetchInventory} />}

                {cartItems.map((item) => (
                    <div key={item.id} data-testid="item-da-venda" className="space-y-3 rounded-lg border border-border bg-card p-3">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="break-words text-base font-medium">{item.name}</p>
                                <p className="text-sm text-muted-foreground">
                                    {item.inventory_id ? `${item.max_qty} no estoque` : item.cost_price > 0 ? "Fora do estoque" : "Fora do estoque · falta o custo"}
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
                            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                <Label htmlFor={`margem-${item.id}`} className="text-sm font-normal text-muted-foreground">Não sabe o custo? Sua margem:</Label>
                                <div className="relative w-20">
                                    <Input
                                        id={`margem-${item.id}`}
                                        type="number"
                                        inputMode="decimal"
                                        min={0}
                                        max={99}
                                        step="1"
                                        placeholder="30"
                                        value={item.margem ?? ""}
                                        onChange={(e) => {
                                            const n = e.target.value === "" ? null : Math.min(99, Math.max(0, Number(e.target.value)));
                                            updateCartItem(item.id, "margem", n);
                                        }}
                                        className="h-10 pr-7"
                                    />
                                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" aria-hidden>%</span>
                                </div>
                                {item.margem != null && item.unit_price > 0 && (
                                    <span className="tabular-nums text-primary">custo {formatBRL(item.cost_price)}</span>
                                )}
                            </div>
                        )}
                    </div>
                ))}

                <div className="space-y-2">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                        <Input
                            aria-label="Nome do produto"
                            placeholder={cartItems.length > 0 ? "Buscar outro produto" : "Buscar produto pelo nome"}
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
                            <p className="text-caption text-muted-foreground">Entra 1 na venda e o resto fica no estoque. Se ela levou mais, aumente na venda.</p>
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

                {paymentMethod === "fiado" && (
                    <div className="space-y-4 rounded-lg border border-border bg-card p-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="venda-entrada" className="text-sm font-medium">Entrada (opcional)</Label>
                            <MoneyInput id="venda-entrada" value={downPayment} onChange={setDownPayment} />
                            {downPaymentNum >= total && total > 0 && (
                                <p role="alert" className="text-caption text-destructive-text">A entrada precisa ser menor que o total da venda.</p>
                            )}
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
                                {total - downPaymentNum > 0 && (
                                    <p data-testid="valor-da-parcela" className="text-sm text-primary tabular-nums">
                                        {numInstallments}x de {formatBRL(Math.round(((total - downPaymentNum) / numInstallments) * 100) / 100)}
                                    </p>
                                )}
                            </div>
                            <Contador label="Em quantas vezes" value={numInstallments} min={1} max={MAX_PARCELAS} onChange={setNumInstallments} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="venda-primeiro-vencimento" className="text-sm font-medium">Primeiro vencimento</Label>
                            <Input id="venda-primeiro-vencimento" type="date" value={firstInstallmentDate} onChange={(e) => setFirstInstallmentDate(e.target.value)} />
                        </div>

                        {primeira && (
                            <div className="space-y-2 border-t border-border pt-3">
                                <p data-testid="previa-das-parcelas" className="text-base font-medium">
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
                                        <span className="w-6 shrink-0 text-sm text-muted-foreground">{i + 1}ª</span>
                                        <Input
                                            type="date"
                                            aria-label={`Vencimento da ${i + 1}ª parcela`}
                                            value={inst.due_date}
                                            onChange={(e) => mudarParcela(i, { due_date: e.target.value })}
                                            className="min-w-0 flex-1"
                                        />
                                        <MoneyInput
                                            aria-label={`Valor da ${i + 1}ª parcela`}
                                            value={inst.amount}
                                            onChange={(v) => mudarParcela(i, { amount: v ?? 0 })}
                                            className="w-28 shrink-0"
                                        />
                                    </div>
                                ))}
                                {!installmentsMatch && (
                                    <p role="alert" className="text-caption text-destructive-text">
                                        A entrada mais as parcelas somam {formatBRL(installmentsTotal)}, e a venda é de {formatBRL(total)}.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </Secao>

            <section className="space-y-4 border-t border-border pt-2">
                <button type="button" className={CLASSE_DO_LINK} aria-expanded={maisOpcoes} onClick={() => setMaisOpcoes((v) => !v)}>
                    Mais opções
                    <ChevronDown className={cn("size-4 transition-transform", maisOpcoes && "rotate-180")} aria-hidden />
                </button>
                {maisOpcoes && (
                    <>
                        <div className="space-y-1.5">
                            <Label htmlFor="venda-data" className="text-sm font-medium">Data da venda</Label>
                            <Input id="venda-data" type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="venda-observacao" className="text-sm font-medium">Anotação</Label>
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
                    </>
                )}
            </section>
        </FormSheet>
    );
}
