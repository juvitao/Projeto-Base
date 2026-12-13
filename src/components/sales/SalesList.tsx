import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Save, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatBRL, getPaymentLabel } from "@/lib/financial-utils";
import { addDays, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { saleNotesSchema } from "@/lib/schemas/sale";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListRow, iniciais } from "@/components/shared/ListRow";
import { StatusTag } from "@/components/shared/StatusTag";
import { CancelSaleDialog } from "@/components/sales/CancelSaleDialog";
import { efeitosDeDesfazer, useSaleActions, type Venda } from "@/hooks/useSales";

interface Props {
    sales: Venda[];
    isLoading: boolean;
    /** Botão do próximo passo, mostrado quando ainda não há venda. */
    emptyAction: React.ReactNode;
}

const POR_PAGINA = 20;

/** Item sem custo cadastrado não tem lucro confiável: a tela diz isso em vez de inventar um número. */
function textoDoLucro(sale: Venda): string {
    return sale.items_without_cost > 0 ? "Custo não informado" : formatBRL(sale.profit);
}

/** "2 produtos, Pix" ou "Fiado em 3 vezes". */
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
    if (sale.open_balance > 0) return <StatusTag tone="neutro">A receber</StatusTag>;
    return <StatusTag tone="resolvido" icon={Check}>Pago</StatusTag>;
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
            toast({ title: "A observação não foi salva", description: parsed.error.issues[0]?.message, variant: "destructive" });
            return;
        }
        try {
            await saveSaleNotes({ id: sale.id, notes: parsed.data });
            toast({ title: "Observação salva" });
        } catch (err) {
            toast({ title: "A observação não foi salva", description: traduzErro(err), variant: "destructive" });
        }
    };

    return (
        <div className="space-y-1.5">
            <p className="text-sm font-medium">Anotação</p>
            <div className="space-y-2">
                <Textarea
                    aria-label={`Observação da venda ${sale.display_id}`}
                    placeholder="Ex.: entregar sábado"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    maxLength={500}
                    className="resize-none"
                />
                <Button variant="outline" size="sm" onClick={salvar} disabled={!mudou || isSavingNotes}>
                    {isSavingNotes ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Salvar
                </Button>
            </div>
        </div>
    );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
    return (
        <div className="flex items-center justify-between gap-3 py-2 text-base">
            <span className="text-muted-foreground">{rotulo}</span>
            <span className="font-medium tabular-nums">{valor}</span>
        </div>
    );
}

/** Lista de vendas agrupada por dia. Tocar na linha abre a venda, onde ficam cancelar e excluir. */
export function SalesList({ sales, isLoading, emptyAction }: Props) {
    const { toast } = useToast();
    const { cancelSale, deleteSale, isCancelling } = useSaleActions();
    const [mostrando, setMostrando] = useState(POR_PAGINA);
    const [abertaId, setAbertaId] = useState<string | null>(null);
    const [toCancel, setToCancel] = useState<Venda | null>(null);
    const [toDelete, setToDelete] = useState<Venda | null>(null);

    // A venda aberta sai sempre da lista viva: depois de cancelar, a folha mostra a situação nova
    const aberta = sales.find((s) => s.id === abertaId) ?? null;

    const dias = useMemo(() => {
        const hoje = getTodayStringInBrazil();
        const ontem = addDays(hoje, -1);
        const grupos: { dia: string; titulo: string; vendas: Venda[] }[] = [];
        for (const venda of sales.slice(0, mostrando)) {
            const ultimo = grupos[grupos.length - 1];
            if (ultimo && ultimo.dia === venda.sale_day) ultimo.vendas.push(venda);
            else grupos.push({ dia: venda.sale_day, titulo: venda.sale_day === hoje ? "Hoje" : venda.sale_day === ontem ? "Ontem" : formatDateBR(venda.sale_day), vendas: [venda] });
        }
        return grupos;
    }, [sales, mostrando]);

    if (isLoading) {
        return (
            <div className="flex h-32 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
        );
    }

    if (sales.length === 0) {
        return (
            <div className="rounded-2xl border border-border bg-card">
                <EmptyState icon={ShoppingBag} title="Nenhuma venda ainda" text="Registre a primeira e ela aparece aqui." action={emptyAction} />
            </div>
        );
    }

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
        <div className="space-y-4">
            {dias.map((grupo) => (
                <section key={grupo.dia} aria-label={`Vendas de ${grupo.titulo.toLowerCase()}`}>
                    <h2 className="mb-2 text-sm text-muted-foreground">{grupo.titulo}</h2>
                    <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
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
                    </div>
                </section>
            ))}

            {sales.length > mostrando && (
                <Button variant="outline" size="sm" onClick={() => setMostrando(mostrando + POR_PAGINA)}>Mostrar mais</Button>
            )}

            {aberta && (
                <Dialog open onOpenChange={(v) => !v && setAbertaId(null)}>
                    <DialogContent className="sm:max-w-md" data-testid="venda-aberta">
                        <DialogHeader className="text-left">
                            <DialogTitle className="text-section">{aberta.client_name ?? "Venda avulsa"}</DialogTitle>
                            <DialogDescription>
                                Venda #{aberta.display_id}, {formatDateBR(aberta.sale_day)}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-1">
                            <p className="text-hero tabular-nums">{aberta.status === "cancelled" ? <s>{formatBRL(aberta.total_amount)}</s> : formatBRL(aberta.total_amount)}</p>
                            <EtiquetaDaVenda sale={aberta} />
                            {aberta.status === "cancelled" && (
                                <p className="pt-1 text-sm text-muted-foreground">Motivo: {aberta.cancel_reason ?? "não informado"}</p>
                            )}
                        </div>

                        <div className="divide-y divide-border">
                            {aberta.items.map((item) => (
                                <Linha key={item.id} rotulo={`${item.quantity}x ${item.name}`} valor={formatBRL(item.quantity * item.unit_price)} />
                            ))}
                            {aberta.discount > 0 && <Linha rotulo="Desconto" valor={`-${formatBRL(aberta.discount)}`} />}
                            <Linha rotulo="Como pagou" valor={getPaymentLabel(aberta.payment_method)} />
                            {aberta.payment_method === "fiado" && (
                                <>
                                    <Linha rotulo="Entrada" valor={aberta.down_payment > 0 ? formatBRL(aberta.down_payment) : "Sem entrada"} />
                                    <Linha rotulo="Falta receber" valor={formatBRL(aberta.open_balance)} />
                                </>
                            )}
                            {aberta.status === "active" && <Linha rotulo="Lucro desta venda" valor={textoDoLucro(aberta)} />}
                        </div>

                        <SaleNotes sale={aberta} />

                        <div className="flex flex-wrap gap-x-4 border-t border-border pt-2">
                            {aberta.status === "active" && (
                                <Button variant="link" size="sm" className="px-2 text-destructive-text" onClick={() => setToCancel(aberta)}>
                                    Cancelar venda
                                </Button>
                            )}
                            <Button variant="link" size="sm" className="px-2 text-destructive-text" onClick={() => setToDelete(aberta)}>
                                Excluir de vez
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            )}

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
        </div>
    );
}
