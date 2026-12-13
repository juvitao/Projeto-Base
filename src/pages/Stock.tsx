import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Camera, Package, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useInventory, useInventoryActions, type ItemDeEstoque } from "@/hooks/useInventory";
import { StockEntryDialog } from "@/components/stock/StockEntryDialog";
import { StockAdjustSheet } from "@/components/stock/StockAdjustSheet";
import { StockEditSheet } from "@/components/stock/StockEditSheet";
import { StockHistorySheet } from "@/components/stock/StockHistorySheet";
import { StockItemSheet, type AcaoDoItem } from "@/components/stock/StockItemSheet";
import { StockTags } from "@/components/stock/StockTags";
import { Page, PageSplit } from "@/components/shared/Page";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterPills } from "@/components/shared/FilterPills";
import { LoadError } from "@/components/shared/LoadError";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { traduzErro } from "@/lib/errors";
import { formatBRL } from "@/lib/financial-utils";

const FILTROS = ["todos", "acabando", "vencendo", "zerados"] as const;
type Filtro = (typeof FILTROS)[number];

const ROTULO: Record<Filtro, string> = { todos: "Todos", acabando: "Acabando", vencendo: "Vencendo", zerados: "Zerados" };

const TITULO: Record<Filtro, string> = {
    todos: "Produtos",
    acabando: "Produtos acabando",
    vencendo: "Vencidos ou vencendo em 30 dias",
    zerados: "Produtos zerados",
};

const VAZIO: Record<Filtro, { titulo: string; texto?: string }> = {
    todos: { titulo: "Nenhum produto encontrado" },
    acabando: { titulo: "Nenhum produto acabando", texto: "O aviso aparece quando a quantidade chega ao mínimo que você definiu no produto." },
    vencendo: { titulo: "Nada vencido nem vencendo", texto: "Aqui entra o que vence nos próximos 30 dias." },
    zerados: { titulo: "Nenhum produto zerado" },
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

    const pilulas = FILTROS.map((id) => ({ id, label: `${ROTULO[id]} ${grupos[id].length}` }));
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
        <Page
            title="Estoque"
            subtitle={grupos.todos.length === 1 ? "1 produto para vender" : `${grupos.todos.length} produtos para vender`}
            action={<Button onClick={() => setNovaEntrada(true)}><Plus /> Entrada de produto</Button>}
        >
            <PageSplit
                main={
            <SectionCard title={TITULO[filtro]} data-testid="lista-do-estoque">
                {grupos.todos.length > 0 && (
                    <div className="space-y-3 p-4">
                        <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                            <Input
                                type="search"
                                aria-label="Buscar produto ou marca"
                                placeholder="Buscar produto ou marca"
                                className="pl-10"
                                value={busca}
                                onChange={(e) => setBusca(e.target.value)}
                            />
                        </div>
                        <FilterPills<Filtro> label="Filtrar estoque" options={pilulas} value={filtro} onChange={setFiltro} />
                    </div>
                )}
                {error ? (
                    <LoadError what="o estoque" message={error} onRetry={refetch} className="rounded-none border-0" />
                ) : isLoading ? (
                    <ListSkeleton />
                ) : grupos.todos.length === 0 ? (
                    <EmptyState icon={Package} title="Seu estoque está vazio" text="Registre o que você comprou para vender." />
                ) : lista.length === 0 ? (
                    <EmptyState icon={Package} title={termo ? "Nenhum produto com esse nome" : VAZIO[filtro].titulo} text={termo ? "Confira a busca ou troque o filtro." : VAZIO[filtro].texto} />
                ) : (
                    lista.map((i) => (
                        <ListRow
                            key={i.id}
                            data-testid="item-estoque"
                            title={i.product_name}
                            subtitle={`${i.brand_name ?? "Sem marca"}, ${formatBRL(i.sale_price)}`}
                            value={i.quantity === 1 ? "1 unidade" : `${i.quantity} unidades`}
                            tag={<StockTags item={i} />}
                            onClick={() => setAberto({ id: i.id, acao: "ficha" })}
                        />
                    ))
                )}
            </SectionCard>
                }
                aside={
            <SectionCard title="Chegou muita coisa de uma vez?">
                <ListRow
                    leading={<Camera aria-hidden />}
                    title="Entrada em lote"
                    subtitle="Vários produtos de uma vez, por foto, planilha ou digitando"
                    to="/stock/entrada-foto"
                />
            </SectionCard>
                }
            />

            {novaEntrada && <StockEntryDialog onClose={() => setNovaEntrada(false)} />}

            {item && aberto?.acao === "ficha" && (
                <StockItemSheet item={item} onClose={() => setAberto(null)} onAction={(acao) => setAberto({ id: item.id, acao })} />
            )}
            {item && aberto?.acao === "entrada" && <StockEntryDialog item={item} onClose={voltarParaFicha} />}
            {item && aberto?.acao === "ajuste" && <StockAdjustSheet item={item} onClose={voltarParaFicha} />}
            {item && aberto?.acao === "editar" && <StockEditSheet item={item} onClose={voltarParaFicha} />}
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
        </Page>
    );
};

export default Stock;
