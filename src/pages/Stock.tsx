import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronRight, Loader2, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useInventory, useInventoryActions, type ItemDeEstoque } from "@/hooks/useInventory";
import { StockEntryDialog } from "@/components/stock/StockEntryDialog";
import { StockAdjustDialog } from "@/components/stock/StockAdjustDialog";
import { StockEditDialog } from "@/components/stock/StockEditDialog";
import { StockHistorySheet } from "@/components/stock/StockHistorySheet";
import { StockItemDialog, type AcaoDoItem } from "@/components/stock/StockItemDialog";
import { StockTags } from "@/components/stock/StockTags";
import { LoadError } from "@/components/shared/LoadError";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { traduzErro } from "@/lib/errors";
import { formatBRL } from "@/lib/financial-utils";

const FILTROS = ["todos", "acabando", "vencendo", "zerados"] as const;
type Filtro = (typeof FILTROS)[number];

const PILULAS: { id: Filtro; rotulo: string }[] = [
    { id: "todos", rotulo: "Todos" },
    { id: "acabando", rotulo: "Acabando" },
    { id: "vencendo", rotulo: "Vencendo em 30 dias" },
    { id: "zerados", rotulo: "Zerados" },
];

const VAZIO: Record<Filtro, string> = {
    todos: "Nenhum produto encontrado.",
    acabando: "Nenhum produto acabando. O aviso aparece quando a quantidade chega ao mínimo que você definiu no produto.",
    vencendo: "Nenhum produto vencido ou vencendo nos próximos 30 dias.",
    zerados: "Nenhum produto zerado.",
};

const Stock = () => {
    const { toast } = useToast();
    const [params] = useSearchParams();
    const { inventory, isLoading, error, refetch } = useInventory();
    const { archiveItem } = useInventoryActions();

    const filtroDaUrl = params.get("filtro") as Filtro | null;
    const [filtro, setFiltro] = useState<Filtro>(filtroDaUrl && FILTROS.includes(filtroDaUrl) ? filtroDaUrl : "todos");
    const [busca, setBusca] = useState("");
    const [novaEntrada, setNovaEntrada] = useState(false);
    // Item aberto e o que se está fazendo com ele ("ficha" é a tela de detalhes)
    const [aberto, setAberto] = useState<{ id: string; acao: AcaoDoItem | "ficha" } | null>(null);

    const grupos = useMemo(() => {
        const ativos = inventory.filter((i) => !i.archived_at);
        return {
            todos: ativos,
            acabando: ativos.filter((i) => i.is_low_stock && i.quantity > 0),
            vencendo: ativos.filter((i) => i.expiry_status !== "ok"),
            zerados: ativos.filter((i) => i.quantity === 0),
        } satisfies Record<Filtro, ItemDeEstoque[]>;
    }, [inventory]);

    const termo = busca.trim().toLowerCase();
    const lista = grupos[filtro].filter((i) =>
        !termo || i.product_name.toLowerCase().includes(termo) || (i.brand_name ?? "").toLowerCase().includes(termo));

    // O item aberto vem sempre da lista atual, para a ficha mostrar o número novo depois de uma entrada ou ajuste
    const item = aberto ? inventory.find((i) => i.id === aberto.id) : undefined;
    const voltarParaFicha = () => setAberto(aberto ? { id: aberto.id, acao: "ficha" } : null);

    const arquivar = async (alvo: ItemDeEstoque) => {
        setAberto(null);
        try {
            await archiveItem.mutateAsync(alvo.id);
            toast({ title: "Produto arquivado", description: "Uma nova entrada desse produto traz ele de volta para a lista." });
        } catch (err) {
            toast({ title: "O produto não foi arquivado", description: traduzErro(err), variant: "destructive" });
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-title">Estoque</h1>
                <Button onClick={() => setNovaEntrada(true)} className="gap-2 active:scale-95 transition-transform">
                    <Plus className="h-4 w-4" /> Entrada de produto
                </Button>
            </div>

            {error ? (
                <LoadError what="o estoque" message={error} onRetry={refetch} />
            ) : isLoading ? (
                <div className="flex items-center justify-center h-32">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
            ) : grupos.todos.length === 0 ? (
                <div className="rounded-2xl border p-8 text-center space-y-1 border-border bg-card">
                    <p className="font-medium">Seu estoque está vazio</p>
                    <p className="text-sm text-muted-foreground">Registre o que você comprou para vender.</p>
                </div>
            ) : (
                <>
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            aria-label="Buscar produto ou marca"
                            placeholder="Buscar produto ou marca"
                            className="pl-9"
                            value={busca}
                            onChange={(e) => setBusca(e.target.value)}
                        />
                    </div>

                    <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar estoque">
                        {PILULAS.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                aria-pressed={filtro === p.id}
                                onClick={() => setFiltro(p.id)}
                                className={`h-11 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-transform active:scale-[0.97] ${filtro === p.id ? "bg-foreground text-background border-foreground" : "bg-card border-border hover:bg-muted"}`}
                            >
                                {p.rotulo} {grupos[p.id].length}
                            </button>
                        ))}
                    </div>

                    {lista.length === 0 ? (
                        <p className="rounded-2xl border p-6 text-center text-sm text-muted-foreground border-border bg-card">{VAZIO[filtro]}</p>
                    ) : (
                        <ul className="rounded-2xl border divide-y border-border bg-card overflow-hidden">
                            {lista.map((i) => (
                                <li key={i.id}>
                                    <button
                                        type="button"
                                        data-testid="item-estoque"
                                        onClick={() => setAberto({ id: i.id, acao: "ficha" })}
                                        className="flex w-full items-center gap-3 p-3 text-left hover:bg-muted/50 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <p className="font-medium text-sm line-clamp-2 break-words">{i.product_name}</p>
                                            <p className="text-caption text-muted-foreground truncate">{i.brand_name ?? "Sem marca"}</p>
                                            <StockTags item={i} />
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className="text-sm font-semibold tabular-nums">{i.quantity === 1 ? "1 unidade" : `${i.quantity} unidades`}</p>
                                            <p className="text-caption text-muted-foreground tabular-nums">{formatBRL(i.sale_price)}</p>
                                        </div>
                                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}

            {novaEntrada && <StockEntryDialog onClose={() => setNovaEntrada(false)} />}

            {item && aberto?.acao === "ficha" && (
                <StockItemDialog item={item} onClose={() => setAberto(null)} onAction={(acao) => setAberto({ id: item.id, acao })} />
            )}
            {item && aberto?.acao === "entrada" && <StockEntryDialog item={item} onClose={voltarParaFicha} />}
            {item && aberto?.acao === "ajuste" && <StockAdjustDialog item={item} onClose={voltarParaFicha} />}
            {item && aberto?.acao === "editar" && <StockEditDialog item={item} onClose={voltarParaFicha} />}
            {item && aberto?.acao === "historico" && <StockHistorySheet item={item} onClose={voltarParaFicha} />}
            <ConfirmDeleteDialog
                open={!!item && aberto?.acao === "arquivar"}
                title="Arquivar este produto?"
                description={item
                    ? `${item.product_name} some da lista e da venda${item.quantity > 0 ? `, mesmo com ${item.quantity} em estoque` : ""}. O histórico fica guardado, e uma nova entrada desse produto traz ele de volta.`
                    : ""}
                confirmLabel="Arquivar"
                onCancel={voltarParaFicha}
                onConfirm={() => item && arquivar(item)}
            />
        </div>
    );
};

export default Stock;
