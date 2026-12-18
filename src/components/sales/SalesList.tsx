import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, Loader2, Pencil, Plus, ShoppingBag } from "lucide-react";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { formatBRL, getPaymentLabel } from "@/lib/financial-utils";
import { addDays, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { saleNotesSchema } from "@/lib/schemas/sale";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterPills } from "@/components/shared/FilterPills";
import { FormSheet } from "@/components/shared/FormSheet";
import { ListRow, iniciais } from "@/components/shared/ListRow";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { SectionCard } from "@/components/shared/SectionCard";
import { StatusTag } from "@/components/shared/StatusTag";
import { CancelSaleDialog } from "@/components/sales/CancelSaleDialog";
import { efeitosDeDesfazer, useSaleActions, type Venda } from "@/hooks/useSales";
import { useClients } from "@/hooks/useClients";
import { useReceivables } from "@/hooks/useReceivables";
import { mensagemDaVenda } from "@/lib/whatsapp";
import { WhatsAppChargeButton } from "@/components/shared/WhatsAppChargeButton";
import { AddItemsSheet } from "@/components/sales/AddItemsSheet";
import { EditSaleSheet } from "@/components/sales/EditSaleSheet";

interface Props {
    /** Todas as vendas, feitas e canceladas: a lista separa as duas. */
    sales: Venda[];
    isLoading: boolean;
}

type Lista = "feitas" | "canceladas";

const POR_PAGINA = 20;

/** Item sem custo cadastrado não tem lucro confiável: a tela diz isso em vez de inventar um número. */
function textoDoLucro(sale: Venda): string {
    return sale.items_without_cost > 0 ? "Custo não informado" : formatBRL(sale.profit);
}

/** "2 produtos, Pix" ou "2 produtos, fiado em 3 vezes". */
function resumoDaVenda(sale: Venda): string {
    const pecas = sale.items.reduce((soma, i) => soma + i.quantity, 0);
    const produtos = pecas === 1 ? "1 produto" : `${pecas} produtos`;
    if (sale.payment_method === "fiado") {
        return `${produtos}, fiado${sale.installments > 1 ? ` em ${sale.installments} vezes` : ""}`;
    }
    return `${produtos}, ${getPaymentLabel(sale.payment_method)}`;
}

function EtiquetaDaVenda({ sale }: { sale: Venda }) {
    if (sale.status === "cancelled") return <StatusTag tone="neutro">Cancelada</StatusTag>;
    if (sale.items_without_cost > 0) return <StatusTag tone="atencao" icon={AlertCircle}>Falta custo</StatusTag>;
    if (sale.open_balance > 0) return <StatusTag tone="neutro">A receber</StatusTag>;
    return <StatusTag tone="resolvido" icon={Check}>Pago</StatusTag>;
}

/** Item sem custo: aviso e campo para ela pôr quanto pagou em cada, sem sair da venda. */
function CustoQueFalta({ itemId, nome }: { itemId: string; nome: string }) {
    const { toast } = useToast();
    const { setItemCost, isSettingCost } = useSaleActions();
    const [custo, setCusto] = useState<number | null>(null);
    const salvar = async () => {
        if (!custo || custo <= 0) return;
        try {
            await setItemCost({ itemId, cost: custo });
            toast({ title: "Custo salvo", description: `Lucro de ${nome} atualizado.` });
        } catch (err) {
            toast({ title: "O custo não foi salvo", description: traduzErro(err), variant: "destructive" });
        }
    };
    return (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
            <span className="flex items-center gap-1 text-sm text-warning"><AlertCircle className="size-4" aria-hidden /> Falta o custo</span>
            <MoneyInput aria-label={`Quanto você pagou em cada ${nome}`} value={custo} onChange={setCusto} placeholder="Pagou em cada" className="h-10 w-36" />
            <Button type="button" size="sm" onClick={salvar} disabled={!custo || isSettingCost}>
                {isSettingCost && <Loader2 className="animate-spin" />} Salvar
            </Button>
        </div>
    );
}

function SaleNotes({ sale }: { sale: Venda }) {
    const { toast } = useToast();
    const { saveSaleNotes, isSavingNotes } = useSaleActions();
    const [notes, setNotes] = useState(sale.notes ?? "");

    useEffect(() => {
        setNotes(sale.notes ?? "");
    }, [sale.notes]);

    const mudou = notes.trim() !== (sale.notes ?? "").trim();
    const salvar = async () => {
        const parsed = saleNotesSchema.safeParse(notes);
        if (!parsed.success) {
            toast({ title: "A anotação não foi salva", description: parsed.error.issues[0]?.message, variant: "destructive" });
            return;
        }
        try {
            await saveSaleNotes({ id: sale.id, notes: parsed.data });
            toast({ title: "Anotação salva" });
        } catch (err) {
            toast({ title: "A anotação não foi salva", description: traduzErro(err), variant: "destructive" });
        }
    };

    return (
        <SectionCard title="Anotação" className="h-auto">
            <div className="space-y-2 p-4">
                <Textarea
                    aria-label={`Anotação da venda ${sale.display_id}`}
                    placeholder="Ex.: entregar sábado"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    maxLength={500}
                    className="resize-none"
                />
                {mudou && (
                    <Button variant="outline" size="sm" className="w-full" onClick={salvar} disabled={isSavingNotes}>
                        {isSavingNotes && <Loader2 className="animate-spin" />}
                        Salvar anotação
                    </Button>
                )}
            </div>
        </SectionCard>
    );
}

/** Lista de vendas em um card só, separada por dia. Tocar na linha abre a folha da venda, onde ficam cancelar e excluir. */
export function SalesList({ sales, isLoading }: Props) {
    const { toast } = useToast();
    const { cancelSale, deleteSale, isCancelling } = useSaleActions();
    const [escolhida, setEscolhida] = useState<Lista>("feitas");
    const [mostrando, setMostrando] = useState(POR_PAGINA);
    const [abertaId, setAbertaId] = useState<string | null>(null);
    const [toCancel, setToCancel] = useState<Venda | null>(null);
    const [toDelete, setToDelete] = useState<Venda | null>(null);

    // A venda aberta sai sempre da lista viva: depois de cancelar, a folha mostra a situação nova
    const aberta = sales.find((s) => s.id === abertaId) ?? null;
    const [acrescentando, setAcrescentando] = useState(false);
    const [editando, setEditando] = useState(false);
    const { clients } = useClients();
    const { receivables } = useReceivables();
    // Resumo atual da venda aberta (já com o que foi acrescentado), para mandar à cliente
    const resumoDaAberta = aberta ? mensagemDaVenda({
        nome: aberta.client_name,
        data: aberta.sale_day,
        itens: aberta.items,
        desconto: aberta.discount,
        total: aberta.total_amount,
        forma: aberta.payment_method,
        entrada: aberta.down_payment,
        formaDaEntrada: null,
        parcelas: receivables
            .filter((r) => r.sale_id === aberta.id && r.status !== "cancelled")
            .map((r) => ({ amount: r.amount_due, due_date: r.due_date })),
    }) : "";
    const telefoneDaAberta = aberta?.client_id ? clients.find((c) => c.id === aberta.client_id)?.phone ?? null : null;

    const canceladas = useMemo(() => sales.filter((s) => s.status === "cancelled"), [sales]);
    // Sem canceladas não há o que escolher: a lista volta para as feitas.
    const lista: Lista = canceladas.length > 0 ? escolhida : "feitas";
    const daLista = useMemo(() => (lista === "canceladas" ? canceladas : sales.filter((s) => s.status === "active")), [lista, canceladas, sales]);

    const dias = useMemo(() => {
        const hoje = getTodayStringInBrazil();
        const ontem = addDays(hoje, -1);
        const grupos: { dia: string; titulo: string; vendas: Venda[] }[] = [];
        for (const venda of daLista.slice(0, mostrando)) {
            const ultimo = grupos[grupos.length - 1];
            if (ultimo && ultimo.dia === venda.sale_day) ultimo.vendas.push(venda);
            else grupos.push({ dia: venda.sale_day, titulo: venda.sale_day === hoje ? "Hoje" : venda.sale_day === ontem ? "Ontem" : formatDateBR(venda.sale_day), vendas: [venda] });
        }
        return grupos;
    }, [daLista, mostrando]);

    const confirmarCancelamento = async (dados: { reason: string; devolver_dinheiro: boolean }) => {
        if (!toCancel) return;
        try {
            await cancelSale({ id: toCancel.id, ...dados });
            toast({ title: `Venda #${toCancel.display_id} cancelada` });
            setToCancel(null);
        } catch (err) {
            toast({ title: "A venda não foi cancelada", description: traduzErro(err), variant: "destructive" });
        }
    };

    const confirmarExclusao = async () => {
        if (!toDelete) return;
        const venda = toDelete;
        setToDelete(null);
        try {
            await deleteSale(venda.id);
            setAbertaId(null);
            toast({ title: `Venda #${venda.display_id} excluída` });
        } catch (err) {
            toast({ title: "A venda não foi excluída", description: traduzErro(err), variant: "destructive" });
        }
    };

    const efeitosDaExclusao = toDelete && toDelete.status === "active" ? efeitosDeDesfazer(toDelete) : [];

    return (
        <>
            <SectionCard
                title={lista === "feitas" ? "Vendas feitas" : "Vendas canceladas"}
                className="h-auto"
                headerAction={canceladas.length > 0 && (
                    <FilterPills<Lista>
                        label="Escolher a lista"
                        options={[
                            { id: "feitas", label: "Feitas" },
                            { id: "canceladas", label: `Canceladas ${canceladas.length}` },
                        ]}
                        value={lista}
                        onChange={(nova) => { setEscolhida(nova); setMostrando(POR_PAGINA); }}
                    />
                )}
            >
                {isLoading ? (
                    <ListSkeleton />
                ) : daLista.length === 0 ? (
                    <EmptyState icon={ShoppingBag} title="Nenhuma venda ainda" text="Registre a primeira e ela aparece aqui." />
                ) : (
                    dias.map((grupo) => (
                        <section key={grupo.dia} aria-label={`Vendas de ${grupo.titulo.toLowerCase()}`} className="divide-y divide-border">
                            <h3 className="bg-muted/60 px-4 py-2 text-sm font-medium text-muted-foreground">{grupo.titulo}</h3>
                            {grupo.vendas.map((sale) => (
                                <ListRow
                                    key={sale.id}
                                    data-testid="venda"
                                    leading={sale.client_name ? iniciais(sale.client_name) : <ShoppingBag aria-hidden />}
                                    title={sale.client_name ?? "Venda avulsa"}
                                    subtitle={resumoDaVenda(sale)}
                                    value={sale.status === "cancelled" ? <s>{formatBRL(sale.total_amount)}</s> : formatBRL(sale.total_amount)}
                                    tag={<EtiquetaDaVenda sale={sale} />}
                                    onClick={() => setAbertaId(sale.id)}
                                />
                            ))}
                        </section>
                    ))
                )}
                {!isLoading && daLista.length > mostrando && (
                    <Button variant="link" className="w-full rounded-none" onClick={() => setMostrando(mostrando + POR_PAGINA)}>
                        Mostrar mais {Math.min(POR_PAGINA, daLista.length - mostrando)}
                    </Button>
                )}
            </SectionCard>

            {aberta && (
                <FormSheet
                    open
                    onClose={() => setAbertaId(null)}
                    title={aberta.client_name ?? "Venda avulsa"}
                    description={`Venda #${aberta.display_id}, ${formatDateBR(aberta.sale_day)}`}
                    data-testid="venda-aberta"
                >
                    <div className="space-y-1">
                        <div className="flex items-center justify-between gap-3">
                            <p className="text-hero tabular-nums">{aberta.status === "cancelled" ? <s>{formatBRL(aberta.total_amount)}</s> : formatBRL(aberta.total_amount)}</p>
                            <EtiquetaDaVenda sale={aberta} />
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {aberta.status === "cancelled" ? `Motivo: ${aberta.cancel_reason ?? "não informado"}` : resumoDaVenda(aberta)}
                        </p>
                    </div>

                    <SectionCard title="O que levou" className="h-auto">
                        {aberta.items.map((item) => (
                            <div key={item.id}>
                                <ListRow
                                    title={item.name}
                                    subtitle={`${item.quantity} x ${formatBRL(item.unit_price)}${item.cost_price > 0 ? `, pagou ${formatBRL(item.cost_price)} em cada` : ""}`}
                                    value={formatBRL(item.quantity * item.unit_price)}
                                />
                                {aberta.status === "active" && item.cost_price === 0 && <CustoQueFalta itemId={item.id} nome={item.name} />}
                            </div>
                        ))}
                        {aberta.discount > 0 && <ListRow title="Desconto" value={`-${formatBRL(aberta.discount)}`} />}
                    </SectionCard>

                    <SectionCard title="Pagamento" className="h-auto">
                        <ListRow title="Como pagou" value={getPaymentLabel(aberta.payment_method)} />
                        {aberta.payment_method === "fiado" && (
                            <>
                                <ListRow title="Entrada" value={aberta.down_payment > 0 ? formatBRL(aberta.down_payment) : "Sem entrada"} />
                                <ListRow title="Falta receber" value={formatBRL(aberta.open_balance)} />
                            </>
                        )}
                        {aberta.status === "active" && <ListRow title="Lucro desta venda" value={textoDoLucro(aberta)} />}
                    </SectionCard>

                    {aberta.status === "active" && (
                        <div className="grid gap-2 sm:grid-cols-3">
                            <Button type="button" variant="outline" onClick={() => setEditando(true)}>
                                <Pencil /> Editar venda
                            </Button>
                            <Button type="button" variant="outline" onClick={() => setAcrescentando(true)}>
                                <Plus /> Pôr mais produto
                            </Button>
                            <WhatsAppChargeButton telefone={telefoneDaAberta} mensagem={resumoDaAberta} rotulo="Enviar resumo no WhatsApp" size="default" className="w-full" />
                        </div>
                    )}

                    <SaleNotes sale={aberta} />

                    <div className="flex flex-wrap gap-x-2">
                        {aberta.status === "active" && (
                            <Button variant="link" size="sm" className="px-2 text-destructive-text" onClick={() => setToCancel(aberta)}>
                                Cancelar venda
                            </Button>
                        )}
                        <Button variant="link" size="sm" className="px-2 text-destructive-text" onClick={() => setToDelete(aberta)}>
                            Excluir de vez
                        </Button>
                    </div>
                </FormSheet>
            )}

            {aberta && acrescentando && <AddItemsSheet sale={aberta} onClose={() => setAcrescentando(false)} onSaved={() => setAcrescentando(false)} />}
            {aberta && editando && <EditSaleSheet sale={aberta} jaRecebido={aberta.received} onClose={() => setEditando(false)} onSaved={() => { setEditando(false); setAbertaId(null); }} />}

            {toCancel && <CancelSaleDialog sale={toCancel} isCancelling={isCancelling} onClose={() => setToCancel(null)} onConfirm={confirmarCancelamento} />}

            <ConfirmDeleteDialog
                open={!!toDelete}
                title={toDelete ? `Excluir de vez a venda #${toDelete.display_id}?` : ""}
                description={toDelete
                    ? `Use só para venda lançada por engano. A venda de ${formatBRL(toDelete.total_amount)} para ${toDelete.client_name ?? "cliente avulsa"} some da lista, junto com as parcelas e com ${formatBRL(toDelete.received)} que ela pôs no caixa${efeitosDaExclusao.length > 0 ? `; ${efeitosDaExclusao.join(" e ")}` : ""}. Não dá para desfazer.`
                    : ""}
                confirmLabel="Excluir de vez"
                onCancel={() => setToDelete(null)}
                onConfirm={confirmarExclusao}
            />
        </>
    );
}
