import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronRight, History, Loader2, Plus } from "lucide-react";
import { prazoDaParcela, tituloDaParcela, useReceivables, type Parcela } from "@/hooks/useReceivables";
import { formatBRL } from "@/lib/financial-utils";
import { mensagemDaCliente } from "@/lib/whatsapp";
import { LoadError } from "@/components/shared/LoadError";
import { WhatsAppChargeButton } from "@/components/shared/WhatsAppChargeButton";
import { ReceivableTag } from "@/components/receivables/ReceivableTag";
import { ReceivableDetailDialog } from "@/components/receivables/ReceivableDetailDialog";
import { ReceivableFormDialog } from "@/components/receivables/ReceivableFormDialog";
import { LegacyDebtImportDialog } from "@/components/receivables/LegacyDebtImportDialog";

type Filtro = "atrasadas" | "a_vencer" | "combinadas" | "todas";

interface Devedora {
    chave: string;
    nome: string;
    telefone: string | null;
    emAberto: number;
    vencido: number;
    parcelas: number;
}

const POR_PAGINA = 20;
const DEVEDORAS_A_VISTA = 5;

/** Quem deve, somando as parcelas em aberto de cada cliente; quem está atrasada vem primeiro. */
function agruparDevedoras(abertas: Parcela[]): Devedora[] {
    const porCliente = new Map<string, Devedora>();
    for (const p of abertas) {
        const chave = p.client_id ?? `sem-cadastro:${p.client_name}`;
        const atual = porCliente.get(chave) ?? { chave, nome: p.client_name || "Sem cliente", telefone: p.client_phone, emAberto: 0, vencido: 0, parcelas: 0 };
        atual.emAberto += p.balance;
        if (p.is_overdue) atual.vencido += p.balance;
        atual.parcelas += 1;
        porCliente.set(chave, atual);
    }
    return [...porCliente.values()].sort((a, b) => b.vencido - a.vencido || b.emAberto - a.emAberto);
}

const Receivables = () => {
    const { receivables, isLoading, error, refetch } = useReceivables();
    const [filtroEscolhido, setFiltroEscolhido] = useState<Filtro | null>(null);
    const [mostrando, setMostrando] = useState(POR_PAGINA);
    const [todasDevedoras, setTodasDevedoras] = useState(false);
    const [openId, setOpenId] = useState<string | null>(null);
    const [formOpen, setFormOpen] = useState(false);
    const [legacyOpen, setLegacyOpen] = useState(false);

    const grupos = useMemo(() => {
        const abertas = receivables.filter((r) => r.status === "pending");
        const atrasadas = abertas.filter((r) => r.is_overdue);
        const aVencer = abertas.filter((r) => !r.is_overdue);
        const devedoras = agruparDevedoras(abertas);
        return {
            abertas,
            listas: {
                atrasadas,
                a_vencer: aVencer,
                combinadas: aVencer.filter((r) => r.is_deferred),
                todas: receivables,
            } satisfies Record<Filtro, Parcela[]>,
            devedoras,
            aReceber: abertas.reduce((s, r) => s + r.balance, 0),
            atrasado: atrasadas.reduce((s, r) => s + r.balance, 0),
            clientesAtrasadas: devedoras.filter((d) => d.vencido > 0).length,
        };
    }, [receivables]);

    // Abre em "Atrasadas"; sem atraso, em "A vencer". Depois vale o que ela escolher.
    const filtro: Filtro = filtroEscolhido ?? (grupos.listas.atrasadas.length > 0 ? "atrasadas" : "a_vencer");
    const lista = grupos.listas[filtro];
    const devedorasVisiveis = todasDevedoras ? grupos.devedoras : grupos.devedoras.slice(0, DEVEDORAS_A_VISTA);

    const pilulas: { id: Filtro; rotulo: string }[] = [
        { id: "atrasadas", rotulo: "Atrasadas" },
        { id: "a_vencer", rotulo: "A vencer" },
        { id: "combinadas", rotulo: "Combinadas" },
        { id: "todas", rotulo: "Todas" },
    ];

    const vazio: Record<Filtro, string> = {
        atrasadas: "Ninguém atrasado.",
        a_vencer: "Nenhuma parcela a vencer.",
        combinadas: "Nenhuma cobrança adiada.",
        todas: "Ninguém te deve nada. Vendas no fiado aparecem aqui.",
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight uppercase">Cobranças</h1>
                <p className="text-sm text-muted-foreground">Quem te deve, o que está atrasado e o que foi combinado</p>
            </div>

            {isLoading ? (
                <div className="flex items-center justify-center h-32">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
            ) : error ? (
                <LoadError what="as cobranças" message={error} onRetry={() => refetch()} />
            ) : (
                <>
                    <div className="rounded-xl border p-5">
                        <p className="text-sm text-muted-foreground">Tenho a receber</p>
                        <p className="text-4xl font-bold tabular-nums tracking-tight" data-testid="total-a-receber">{formatBRL(grupos.aReceber)}</p>
                        {grupos.atrasado > 0 && (
                            <p className="text-sm text-destructive mt-1" data-testid="total-atrasado">
                                {formatBRL(grupos.atrasado)} atrasado, de {grupos.clientesAtrasadas} {grupos.clientesAtrasadas === 1 ? "cliente" : "clientes"}
                            </p>
                        )}
                    </div>

                    {grupos.devedoras.length > 0 && (
                        <section className="space-y-2" aria-labelledby="quem-deve">
                            <h2 id="quem-deve" className="text-lg font-bold">Quem está devendo</h2>
                            <div className="rounded-xl border divide-y">
                                {devedorasVisiveis.map((d) => (
                                    <div key={d.chave} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3" data-testid="devedora">
                                        <div className="min-w-0">
                                            <p className="font-medium text-sm truncate">{d.nome}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {d.parcelas === 1 ? "1 parcela em aberto" : `${d.parcelas} parcelas em aberto`}
                                                {d.vencido > 0 && <span className="text-destructive">, {formatBRL(d.vencido)} atrasado</span>}
                                            </p>
                                        </div>
                                        <div className="flex items-start justify-between gap-3 sm:justify-end">
                                            <p className="text-sm font-bold tabular-nums pt-1.5">{formatBRL(d.emAberto)}</p>
                                            <WhatsAppChargeButton
                                                telefone={d.telefone}
                                                mensagem={mensagemDaCliente({ nome: d.nome, emAberto: d.emAberto, vencido: d.vencido })}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {grupos.devedoras.length > DEVEDORAS_A_VISTA && (
                                <Button variant="ghost" size="sm" className="active:scale-95 transition-transform" onClick={() => setTodasDevedoras(!todasDevedoras)}>
                                    {todasDevedoras ? "Mostrar menos" : `Ver todas (${grupos.devedoras.length})`}
                                </Button>
                            )}
                        </section>
                    )}

                    <section className="space-y-3" aria-labelledby="parcelas">
                        <h2 id="parcelas" className="text-lg font-bold">Parcelas</h2>
                        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar parcelas">
                            {pilulas.map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    aria-pressed={filtro === p.id}
                                    onClick={() => { setFiltroEscolhido(p.id); setMostrando(POR_PAGINA); }}
                                    className={`h-9 rounded-full border px-3.5 text-sm font-medium transition-transform active:scale-95 ${filtro === p.id ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted"}`}
                                >
                                    {p.rotulo} {grupos.listas[p.id].length}
                                </button>
                            ))}
                        </div>

                        {lista.length === 0 ? (
                            <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">{vazio[filtro]}</p>
                        ) : (
                            <div className="rounded-xl border divide-y">
                                {lista.slice(0, mostrando).map((p) => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        data-testid="parcela"
                                        onClick={() => setOpenId(p.id)}
                                        className="w-full flex items-center gap-3 p-3 text-left hover:bg-muted/50 active:bg-muted first:rounded-t-xl last:rounded-b-xl"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <p className="font-medium text-sm truncate">{p.client_name || "Sem cliente"}</p>
                                            <p className="text-xs text-muted-foreground truncate">
                                                {tituloDaParcela(p)}, {prazoDaParcela(p).toLowerCase()}
                                                {p.is_deferred && p.last_deferral_reason ? ` (${p.last_deferral_reason})` : ""}
                                            </p>
                                            {p.status === "pending" && p.amount_paid > 0 && (
                                                <p className="text-xs text-muted-foreground">Recebido {formatBRL(p.amount_paid)} de {formatBRL(p.amount_due)}</p>
                                            )}
                                        </div>
                                        <div className="text-right shrink-0 space-y-1">
                                            <p className="text-sm font-bold tabular-nums">{formatBRL(p.status === "pending" ? p.balance : p.amount_due)}</p>
                                            <ReceivableTag parcela={p} />
                                        </div>
                                        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                                    </button>
                                ))}
                            </div>
                        )}
                        {lista.length > mostrando && (
                            <Button variant="outline" size="sm" className="active:scale-95 transition-transform" onClick={() => setMostrando(mostrando + POR_PAGINA)}>
                                Mostrar mais
                            </Button>
                        )}
                    </section>

                    <div className="flex flex-wrap gap-2">
                        <Button variant="ghost" size="sm" className="gap-1.5 active:scale-95 transition-transform" onClick={() => setFormOpen(true)}>
                            <Plus className="h-4 w-4" /> Lançar fiado avulso
                        </Button>
                        <Button variant="ghost" size="sm" className="gap-1.5 active:scale-95 transition-transform" onClick={() => setLegacyOpen(true)}>
                            <History className="h-4 w-4" /> Lançar dívida antiga
                        </Button>
                    </div>
                </>
            )}

            <ReceivableDetailDialog receivableId={openId} onClose={() => setOpenId(null)} />
            <ReceivableFormDialog open={formOpen} onClose={() => setFormOpen(false)} />
            <LegacyDebtImportDialog open={legacyOpen} onClose={() => setLegacyOpen(false)} />
        </div>
    );
};

export default Receivables;
