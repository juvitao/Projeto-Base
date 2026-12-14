import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, HandCoins, Loader2, MessageCircle, Pencil, ShoppingBag, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { formatBRL, getPaymentLabel } from "@/lib/financial-utils";
import { formatDateBR } from "@/lib/dateUtils";
import { traduzErro } from "@/lib/errors";
import { linkWhatsApp, mensagemDaCliente } from "@/lib/whatsapp";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { FormSheet } from "@/components/shared/FormSheet";
import { HeroNumber } from "@/components/shared/HeroNumber";
import { ListRow } from "@/components/shared/ListRow";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { LoadError } from "@/components/shared/LoadError";
import { QuickActions, type Atalho } from "@/components/shared/QuickActions";
import { SectionCard } from "@/components/shared/SectionCard";
import { StatusTag } from "@/components/shared/StatusTag";
import { ClientFormDialog } from "@/components/clients/ClientFormDialog";
import { ReceivableTag } from "@/components/receivables/ReceivableTag";
import { ReceivableDetailDialog } from "@/components/receivables/ReceivableDetailDialog";
import { PostponeSheet } from "@/components/receivables/PostponeSheet";
import { SaleFormSheet } from "@/components/sales/SaleFormSheet";
import {
    useArchiveClient,
    useClientHistory,
    useSaveClientNotes,
    type ClienteDaLista,
    type VendaDaCliente,
} from "@/hooks/useClients";
import { prazoDaParcela, tituloDaParcela, useReceivables, type Parcela } from "@/hooks/useReceivables";

interface Props {
    /** Cliente aberta, vinda da lista em cache: editar ou arquivar reflete aqui na hora. */
    client: ClienteDaLista | null;
    onClose: () => void;
    /** Abre a ficha de outra cliente (a dona de um telefone repetido). */
    onOpenOther: (clientId: string) => void;
}

const COMPRAS_NA_FRENTE = 5;

/** Um produto por linha ("1x Batom"), e a forma de pagamento no fim. */
function ResumoDaCompra({ sale }: { sale: VendaDaCliente }) {
    return (
        <span className="mt-1 block space-y-0.5">
            {sale.items.map((i, n) => (
                <span key={n} className="flex gap-2">
                    <span className="shrink-0 font-medium tabular-nums text-foreground/80">{i.quantity}x</span>
                    <span className="min-w-0">{i.name}</span>
                </span>
            ))}
            <span className="block pt-1 text-caption">
                {getPaymentLabel(sale.payment_method)}
                {sale.notes && `. Anotação: ${sale.notes}`}
            </span>
        </span>
    );
}

function detalheDaParcela(p: Parcela): string {
    const partes = [prazoDaParcela(p)];
    if (p.status === "pending" && p.amount_paid > 0) partes.push(`falta ${formatBRL(p.balance)}`);
    if (p.deferral_count > 0) partes.push(`adiada ${p.deferral_count} ${p.deferral_count === 1 ? "vez" : "vezes"}`);
    return partes.join(", ");
}

/** Ficha da cliente: quanto ela deve, o que fazer agora, as parcelas, as compras e os dados. */
export function ClientDetailSheet({ client, onClose, onOpenOther }: Props) {
    const { toast } = useToast();
    const { sales, isLoading: carregandoCompras, error: erroDasCompras, refetch: recarregarCompras } = useClientHistory(client?.id ?? null);
    // Parcelas pelo id da cliente: fiado avulso e dívida antiga aparecem junto com as de venda
    const cobrancas = useReceivables();
    const receivables = cobrancas.receivables.filter((r) => r.client_id === client?.id);
    const isLoading = carregandoCompras || cobrancas.isLoading;
    const historyError = erroDasCompras ?? cobrancas.error;
    const refetch = () => { recarregarCompras(); cobrancas.refetch(); };
    const [openReceivableId, setOpenReceivableId] = useState<string | null>(null);
    const [reagendando, setReagendando] = useState<Parcela | null>(null);
    const { saveNotes, isSavingNotes } = useSaveClientNotes();
    const { archiveClient, isArchiving } = useArchiveClient();
    const [notes, setNotes] = useState("");
    const [editOpen, setEditOpen] = useState(false);
    const [saleOpen, setSaleOpen] = useState(false);
    const [todasAsCompras, setTodasAsCompras] = useState(false);
    const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);

    // A anotação e a lista curta de compras acompanham a cliente aberta
    useEffect(() => {
        setNotes(client?.notes ?? "");
    }, [client?.id, client?.notes]);
    useEffect(() => {
        setTodasAsCompras(false);
    }, [client?.id]);

    if (!client) return null;

    const arquivada = !!client.archived_at;
    const anotacaoMudou = notes.trim() !== (client.notes ?? "").trim();
    const primeiraAberta = receivables.find((r) => r.status === "pending");

    const handleSaveNotes = async () => {
        try {
            await saveNotes({ id: client.id, notes });
            toast({ title: "Anotação salva" });
        } catch (err) {
            toast({ title: "A anotação não foi salva", description: traduzErro(err), variant: "destructive" });
        }
    };

    const handleArchive = async (arquivar: boolean) => {
        setConfirmArchiveOpen(false);
        try {
            await archiveClient({ id: client.id, arquivar });
            toast({ title: arquivar ? "Cliente arquivada" : "Cliente reativada" });
            if (arquivar) onClose();
        } catch (err) {
            toast({
                title: arquivar ? "A cliente não foi arquivada" : "A cliente não foi reativada",
                description: traduzErro(err),
                variant: "destructive",
            });
        }
    };

    const cobrar = () => {
        const link = linkWhatsApp(client.phone, mensagemDaCliente({ nome: client.name, emAberto: client.open_balance, vencido: client.overdue_balance }));
        if (!link) {
            toast({ title: "Sem telefone válido no cadastro", description: "Toque em Editar e ponha o WhatsApp dela.", variant: "destructive" });
            return;
        }
        window.open(link, "_blank", "noopener,noreferrer");
    };

    const atalhos: Atalho[] = [
        ...(client.open_balance > 0
            ? [
                ...(primeiraAberta ? [{ label: "Receber", icon: HandCoins, onClick: () => setOpenReceivableId(primeiraAberta.id) }] : []),
                { label: "Cobrar", icon: MessageCircle, onClick: cobrar },
                ...(primeiraAberta ? [{ label: "Reagendar", icon: CalendarClock, onClick: () => setReagendando(primeiraAberta) }] : []),
            ]
            : []),
        ...(arquivada
            ? [{ label: "Reativar", icon: ArchiveRestore, onClick: () => handleArchive(false) }]
            : [{ label: "Vender", icon: ShoppingBag, onClick: () => setSaleOpen(true) }]),
        { label: "Editar", icon: Pencil, onClick: () => setEditOpen(true) },
    ];

    const dados = [
        client.birth_date && { rotulo: "Aniversário", valor: formatDateBR(client.birth_date).slice(0, 5) },
        client.address && { rotulo: "Endereço", valor: client.address },
        client.email && { rotulo: "E-mail", valor: client.email },
        { rotulo: "Já comprou", valor: formatBRL(client.total_purchased) },
        Number(client.historico_comprado) > 0 && { rotulo: "Comprou na planilha", valor: formatBRL(Number(client.historico_comprado)) },
        Number(client.historico_comprado) > 0 && { rotulo: "Pagou na planilha", valor: formatBRL(Number(client.historico_pago)) },
        client.created_at && { rotulo: "Cliente desde", valor: formatDateBR(client.created_at) },
    ].filter((d): d is { rotulo: string; valor: string } => !!d);

    const comprasVisiveis = todasAsCompras ? sales : sales.slice(0, COMPRAS_NA_FRENTE);

    return (
        <>
            <FormSheet
                open
                onClose={onClose}
                title={client.name}
                description={client.phone || "Sem telefone no cadastro"}
                data-testid="ficha-da-cliente"
            >
                {arquivada && (
                    <div><StatusTag tone="neutro" icon={Archive}>{`Arquivada em ${formatDateBR(client.archived_at)}`}</StatusTag></div>
                )}

                <div>
                    <HeroNumber
                        label="Deve"
                        value={client.open_balance}
                        support={client.overdue_balance > 0
                            ? `${formatBRL(client.overdue_balance)} atrasado`
                            : client.open_balance > 0 ? "Nada atrasado" : "Está em dia"}
                    >
                        <QuickActions items={atalhos} />
                    </HeroNumber>
                </div>

                {historyError ? (
                    <LoadError what="as compras e parcelas" message={historyError} onRetry={refetch} />
                ) : (
                    <>
                        {(isLoading || receivables.length > 0) && (
                            <SectionCard title="Parcelas" className="h-auto">
                                {isLoading ? <ListSkeleton /> : receivables.map((recv) => (
                                    <ListRow
                                        key={recv.id}
                                        data-testid="parcela-da-cliente"
                                        title={tituloDaParcela(recv)}
                                        subtitle={detalheDaParcela(recv)}
                                        value={formatBRL(recv.amount_due)}
                                        tag={<ReceivableTag parcela={recv} />}
                                        onClick={() => setOpenReceivableId(recv.id)}
                                    />
                                ))}
                            </SectionCard>
                        )}

                        <SectionCard title={sales.length > 0 ? `Compras (${sales.length})` : "Compras"} className="h-auto">
                            {isLoading ? (
                                <ListSkeleton />
                            ) : sales.length === 0 ? (
                                <EmptyState icon={ShoppingBag} title="Ela ainda não comprou nada" />
                            ) : (
                                comprasVisiveis.map((sale) => {
                                    const cancelada = sale.status === "cancelled";
                                    return (
                                        <ListRow
                                            key={sale.id}
                                            data-testid="compra-da-cliente"
                                            title={formatDateBR(sale.sale_day)}
                                            subtitle={<ResumoDaCompra sale={sale} />}
                                            value={cancelada ? <s>{formatBRL(sale.total_amount)}</s> : formatBRL(sale.total_amount)}
                                            tag={cancelada ? <StatusTag tone="neutro">Cancelada</StatusTag> : undefined}
                                        />
                                    );
                                })
                            )}
                            {!isLoading && !todasAsCompras && sales.length > COMPRAS_NA_FRENTE && (
                                <Button variant="link" className="w-full rounded-none" onClick={() => setTodasAsCompras(true)}>
                                    Ver todas
                                </Button>
                            )}
                        </SectionCard>
                    </>
                )}

                <SectionCard title="Anotações" className="h-auto">
                    <div className="space-y-2 p-4">
                        <Textarea
                            aria-label="Anotações da cliente"
                            placeholder="Preferências, recados, o que ela gosta"
                            // Cresce com o texto (o histórico das planilhas é longo); passa de metade da tela, rola por dentro.
                            className="min-h-[160px] max-h-[55vh] resize-y leading-relaxed [field-sizing:content]"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                        />
                        {notes.length > 2000 && (
                            <p role="alert" className="text-caption text-destructive-text">Anotação longa demais: o limite é 2.000 letras.</p>
                        )}
                        {anotacaoMudou && (
                            <Button variant="outline" size="sm" className="w-full" onClick={handleSaveNotes} disabled={isSavingNotes || notes.length > 2000}>
                                {isSavingNotes && <Loader2 className="animate-spin" />}
                                Salvar anotação
                            </Button>
                        )}
                    </div>
                </SectionCard>

                <SectionCard title="Dados" className="h-auto">
                    {dados.map((d) => <ListRow key={d.rotulo} title={d.rotulo} value={<span className="font-medium">{d.valor}</span>} />)}
                </SectionCard>

                {!arquivada && (
                    <div>
                        <Button variant="link" size="sm" className="px-2 text-destructive-text" onClick={() => setConfirmArchiveOpen(true)} disabled={isArchiving}>
                            {isArchiving && <Loader2 className="animate-spin" />}
                            Arquivar cliente
                        </Button>
                    </div>
                )}
            </FormSheet>

            <ReceivableDetailDialog receivableId={openReceivableId} onClose={() => setOpenReceivableId(null)} />
            {reagendando && <PostponeSheet parcela={reagendando} emAberto={receivables.filter((r) => r.status === "pending")} onClose={() => setReagendando(null)} />}

            <SaleFormSheet open={saleOpen} onClose={() => setSaleOpen(false)} initialClient={client} />

            <ClientFormDialog
                open={editOpen}
                onClose={() => setEditOpen(false)}
                client={client}
                onUseExisting={(outra) => onOpenOther(outra.id)}
                useExistingLabel="Abrir o cadastro dela"
                offerArchived
            />

            <ConfirmDeleteDialog
                open={confirmArchiveOpen}
                title={`Arquivar ${client.name}?`}
                description={client.open_balance > 0
                    ? `Ela ainda deve ${formatBRL(client.open_balance)}. As parcelas continuam em Cobranças. Ela some da lista e da busca da venda, e você pode reativar quando quiser.`
                    : "Ela some da lista e da busca da venda. As compras dela continuam no histórico, e você pode reativar quando quiser."}
                confirmLabel="Arquivar cliente"
                onCancel={() => setConfirmArchiveOpen(false)}
                onConfirm={() => handleArchive(true)}
            />
        </>
    );
}
