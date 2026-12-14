import { useMemo, useState, type FormEvent } from "react";
import { Loader2, Minus, Plus, Search, Trash2 } from "lucide-react";
import { FormSheet } from "@/components/shared/FormSheet";
import { FilterPills } from "@/components/shared/FilterPills";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { MargemDoCusto } from "@/components/shared/MargemDoCusto";
import { SugestaoDeEscrita } from "@/components/shared/SugestaoDeEscrita";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useInventory, type ItemDeEstoque } from "@/hooks/useInventory";
import { useSaleActions, type Venda } from "@/hooks/useSales";
import { formatBRL } from "@/lib/financial-utils";
import { addDays, getTodayStringInBrazil } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";

interface Linha {
    id: number;
    inventory_id: string | null;
    name: string;
    quantity: number;
    unit_price: number | null;
    cost_price: number | null;
    max_qty: number;
}

type Forma = "pix" | "dinheiro" | "debito" | "credito" | "fiado";

const FORMAS: { id: Forma; label: string }[] = [
    { id: "pix", label: "Pix" },
    { id: "dinheiro", label: "Dinheiro" },
    { id: "debito", label: "Débito" },
    { id: "credito", label: "Crédito" },
    { id: "fiado", label: "Fiado" },
];

let proximoId = 0;

interface Props {
    sale: Venda;
    onClose: () => void;
    /** Depois de salvar: a tela da venda oferece mandar o resumo atualizado. */
    onSaved: () => void;
}

/** Pôr mais produto numa venda já lançada, e dizer como ela paga o que foi acrescentado. */
export function AddItemsSheet({ sale, onClose, onSaved }: Props) {
    const { toast } = useToast();
    const { addItems, isAddingItems } = useSaleActions();
    const { inventory } = useInventory();
    const disponiveis = inventory.filter((i) => i.quantity > 0 && !i.archived_at);
    const nomes = useMemo(() => inventory.map((i) => i.product_name), [inventory]);
    const [busca, setBusca] = useState("");
    const [linhas, setLinhas] = useState<Linha[]>([]);
    const [forma, setForma] = useState<Forma>(sale.payment_method === "fiado" ? "fiado" : "pix");
    const hoje = getTodayStringInBrazil();
    const [vencimento, setVencimento] = useState(addDays(hoje, 30));

    const termo = busca.trim().toLowerCase();
    const achados = termo.length >= 2 ? disponiveis.filter((i) => i.product_name.toLowerCase().includes(termo)) : [];
    const acrescimo = linhas.reduce((s, l) => s + l.quantity * (l.unit_price ?? 0), 0);

    const por = (inv: ItemDeEstoque | null) => {
        setLinhas((atual) => [
            ...atual,
            {
                id: ++proximoId,
                inventory_id: inv?.id ?? null,
                name: inv?.product_name ?? busca.trim(),
                quantity: 1,
                unit_price: inv?.sale_price ?? null,
                cost_price: null,
                max_qty: inv?.quantity ?? 999,
            },
        ]);
        setBusca("");
    };
    const mudar = (id: number, campo: Partial<Linha>) => setLinhas((atual) => atual.map((l) => (l.id === id ? { ...l, ...campo } : l)));

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
        const semPreco = linhas.find((l) => !l.unit_price || l.unit_price <= 0);
        if (linhas.length === 0 || semPreco) {
            toast({ title: semPreco ? `Ponha o valor de ${semPreco.name}.` : "Escolha pelo menos um produto.", variant: "destructive" });
            return;
        }
        if (forma === "fiado" && !sale.client_id) {
            toast({ title: "Venda sem cliente não pode ficar fiado.", variant: "destructive" });
            return;
        }
        try {
            await addItems({
                saleId: sale.id,
                items: linhas.map((l) => ({
                    inventory_id: l.inventory_id,
                    name: l.name,
                    quantity: l.quantity,
                    unit_price: l.unit_price!,
                    ...(l.inventory_id ? {} : { cost_price: l.cost_price ?? 0 }),
                })),
                payment_method: forma,
                due_date: forma === "fiado" ? vencimento : undefined,
            });
            toast({ title: "Produto acrescentado", description: `A venda subiu ${formatBRL(acrescimo)}.` });
            onSaved();
        } catch (err) {
            toast({ title: "O produto não foi acrescentado", description: traduzErro(err), variant: "destructive" });
        }
    };

    return (
        <FormSheet
            open
            onClose={onClose}
            busy={isAddingItems}
            onSubmit={salvar}
            title={`Pôr mais produto na venda #${sale.display_id}`}
            description={`${sale.client_name ?? "Venda avulsa"}. Hoje a venda está em ${formatBRL(sale.total_amount)}.`}
            footer={
                <Button type="submit" disabled={isAddingItems || linhas.length === 0}>
                    {isAddingItems && <Loader2 className="animate-spin" />}
                    {linhas.length === 0 ? "Escolha o produto" : `Acrescentar ${formatBRL(acrescimo)}`}
                </Button>
            }
        >
            {linhas.map((l) => (
                <div key={l.id} className="space-y-3 rounded-lg border border-border bg-card p-3">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="break-words text-base font-medium">{l.name}</p>
                            <p className="text-sm text-muted-foreground">{l.inventory_id ? `${l.max_qty} no estoque` : "Fora do estoque"}</p>
                        </div>
                        <p className="shrink-0 text-base font-semibold tabular-nums">{formatBRL(l.quantity * (l.unit_price ?? 0))}</p>
                    </div>
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div role="group" aria-label={`Quantidade de ${l.name}`} className="flex items-center gap-1">
                            {l.quantity <= 1 ? (
                                <Button type="button" variant="outline" size="icon" aria-label="Tirar" className="text-destructive-text" onClick={() => setLinhas((a) => a.filter((x) => x.id !== l.id))}><Trash2 /></Button>
                            ) : (
                                <Button type="button" variant="outline" size="icon" aria-label="Diminuir" onClick={() => mudar(l.id, { quantity: l.quantity - 1 })}><Minus /></Button>
                            )}
                            <span className="w-10 text-center text-base font-semibold tabular-nums">{l.quantity}</span>
                            <Button type="button" variant="outline" size="icon" aria-label="Aumentar" disabled={l.quantity >= l.max_qty} onClick={() => mudar(l.id, { quantity: l.quantity + 1 })}><Plus /></Button>
                        </div>
                        {!l.inventory_id && (
                            <div className="w-32 space-y-1">
                                <Label htmlFor={`acr-custo-${l.id}`} className="text-caption text-muted-foreground">Você pagou em cada</Label>
                                <MoneyInput id={`acr-custo-${l.id}`} value={l.cost_price} onChange={(v) => mudar(l.id, { cost_price: v })} placeholder="Opcional" />
                            </div>
                        )}
                        <div className="w-32 space-y-1">
                            <Label htmlFor={`acr-valor-${l.id}`} className="text-caption text-muted-foreground">Valor de cada</Label>
                            <MoneyInput id={`acr-valor-${l.id}`} value={l.unit_price} onChange={(v) => mudar(l.id, { unit_price: v })} />
                        </div>
                    </div>
                    {!l.inventory_id && (
                        <MargemDoCusto id={`acr-margem-${l.id}`} preco={l.unit_price} custo={l.cost_price} onCusto={(v) => mudar(l.id, { cost_price: v })} />
                    )}
                </div>
            ))}

            <div className="space-y-2">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input aria-label="Nome do produto" placeholder="Buscar produto pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-10" autoComplete="off" />
                </div>
                {busca && <SugestaoDeEscrita texto={busca} nomesConhecidos={nomes} onUsar={setBusca} />}
                {termo.length >= 2 && (
                    <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
                        {achados.map((inv) => (
                            <button key={inv.id} type="button" className="flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-muted active:bg-border" onClick={() => por(inv)}>
                                <span className="min-w-0 break-words text-base font-medium">{inv.product_name}</span>
                                <span className="shrink-0 text-right text-sm text-muted-foreground tabular-nums">{formatBRL(inv.sale_price)} · {inv.quantity} no estoque</span>
                            </button>
                        ))}
                        {achados.length === 0 && <p className="px-3 py-3 text-sm text-muted-foreground">Nenhum produto com esse nome no estoque.</p>}
                        <button type="button" className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-primary transition-colors hover:bg-muted active:bg-border" onClick={() => por(null)}>
                            <Plus className="size-4 shrink-0" aria-hidden />
                            <span className="min-w-0 break-words">Pôr "{busca.trim()}" sem tirar do estoque</span>
                        </button>
                    </div>
                )}
            </div>

            {linhas.length > 0 && (
                <div className="space-y-2">
                    <Label>Como ela paga o acréscimo</Label>
                    <FilterPills<Forma> label="Como ela paga o acréscimo" options={FORMAS} value={forma} onChange={setForma} />
                    {forma === "fiado" ? (
                        <div className="space-y-1.5">
                            <Label htmlFor="acr-vencimento">Vence em</Label>
                            <Input id="acr-vencimento" type="date" min={hoje} max={addDays(hoje, 365)} value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
                            <p className="text-caption text-muted-foreground">Vira uma parcela nova dessa venda, de {formatBRL(acrescimo)}.</p>
                        </div>
                    ) : (
                        <p className="text-caption text-muted-foreground">{formatBRL(acrescimo)} entram no caixa hoje.</p>
                    )}
                </div>
            )}
        </FormSheet>
    );
}
