import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { History, PartyPopper, Plus, Users } from "lucide-react";
import { prazoDaParcela, tituloDaParcela, useReceivables, type Parcela } from "@/hooks/useReceivables";
import { useClients } from "@/hooks/useClients";
import { formatBRL } from "@/lib/financial-utils";
import { Page, PageGrid } from "@/components/shared/Page";
import { HeroNumber } from "@/components/shared/HeroNumber";
import { QuickActions } from "@/components/shared/QuickActions";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow, iniciais } from "@/components/shared/ListRow";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterPills } from "@/components/shared/FilterPills";
import { LoadError } from "@/components/shared/LoadError";
import { ClientDetailSheet } from "@/components/clients/ClientDetailSheet";
import { ReceivableTag } from "@/components/receivables/ReceivableTag";
import { ReceivableDetailDialog } from "@/components/receivables/ReceivableDetailDialog";
import { ReceivableFormSheet } from "@/components/receivables/ReceivableFormSheet";
import { LegacyDebtSheet } from "@/components/receivables/LegacyDebtSheet";

type Filtro = "atrasadas" | "a_vencer" | "combinadas" | "todas";

interface Devedora {
    chave: string;
    /** Cadastro da cliente: é ele que a linha abre. */
    clientId: string | null;
    nome: string;
    emAberto: number;
    vencido: number;
    parcelas: number;
}

const POR_PAGINA = 20;
const DEVEDORAS_A_VISTA = 5;

const PILULAS: readonly (readonly [Filtro, string])[] = [
    ["atrasadas", "Atrasadas"],
    ["a_vencer", "A vencer"],
    ["combinadas", "Combinadas"],
    ["todas", "Todas"],
];

const VAZIO: Record<Filtro, { titulo: string; texto?: string }> = {
    atrasadas: { titulo: "Ninguém atrasado" },
    a_vencer: { titulo: "Nenhuma parcela a vencer" },
    combinadas: { titulo: "Nenhuma cobrança adiada", texto: "O que você combinar de adiar aparece aqui." },
    todas: { titulo: "Ninguém te deve nada", texto: "Vendas no fiado aparecem aqui." },
};

/** Quem deve, somando as parcelas em aberto de cada cliente; quem está atrasada vem primeiro. */
function agruparDevedoras(abertas: Parcela[]): Devedora[] {
    const porCliente = new Map<string, Devedora>();
    for (const p of abertas) {
        const chave = p.client_id ?? `sem-cadastro:${p.client_name}`;
        const atual = porCliente.get(chave) ?? { chave, clientId: p.client_id, nome: p.client_name || "Sem cliente", emAberto: 0, vencido: 0, parcelas: 0 };
        atual.emAberto += p.balance;
        if (p.is_overdue) atual.vencido += p.balance;
        atual.parcelas += 1;
        porCliente.set(chave, atual);
    }
    return [...porCliente.values()].sort((a, b) => b.vencido - a.vencido || b.emAberto - a.emAberto);
}

const Receivables = () => {
    const { receivables, isLoading, error, refetch } = useReceivables();
    const { clients } = useClients();
    const [filtroEscolhido, setFiltroEscolhido] = useState<Filtro | null>(null);
    const [mostrando, setMostrando] = useState(POR_PAGINA);
    const [todasDevedoras, setTodasDevedoras] = useState(false);
    const [openId, setOpenId] = useState<string | null>(null);
    const [fichaDe, setFichaDe] = useState<string | null>(null);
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
    const pilulas = PILULAS.map(([id, rotulo]) => ({ id, label: `${rotulo} ${grupos.listas[id].length}` }));
    const fichaAberta = fichaDe ? clients.find((c) => c.id === fichaDe) ?? null : null;

    return (
        <Page title="Cobranças" subtitle="Quem te deve, o que atrasou e o que foi combinado">
            {error ? (
                <LoadError what="as cobranças" message={error} onRetry={() => refetch()} />
            ) : (
                <>
                    <PageGrid>
                        <HeroNumber
                            label="Tenho a receber"
                            value={grupos.aReceber}
                            support={isLoading
                                ? "Carregando..."
                                : grupos.atrasado > 0
                                    ? `${formatBRL(grupos.atrasado)} atrasado, de ${grupos.clientesAtrasadas} ${grupos.clientesAtrasadas === 1 ? "cliente" : "clientes"}`
                                    : "Nada atrasado"}
                            data-testid="total-a-receber"
                        >
                            <QuickActions
                                items={[
                                    { label: "Lançar fiado avulso", icon: Plus, onClick: () => setFormOpen(true) },
                                    { label: "Lançar dívida antiga", icon: History, onClick: () => setLegacyOpen(true) },
                                ]}
                            />
                        </HeroNumber>

                        <SectionCard title="Quem está devendo">
                            {isLoading ? (
                                <ListSkeleton />
                            ) : grupos.devedoras.length === 0 ? (
                                <EmptyState icon={Users} title="Ninguém te deve nada" text="Vendas no fiado aparecem aqui." />
                            ) : (
                                devedorasVisiveis.map((d) => {
                                    const temFicha = !!d.clientId && clients.some((c) => c.id === d.clientId);
                                    return (
                                        <ListRow
                                            key={d.chave}
                                            data-testid="devedora"
                                            leading={iniciais(d.nome)}
                                            title={d.nome}
                                            subtitle={
                                                <>
                                                    {d.parcelas === 1 ? "1 parcela em aberto" : `${d.parcelas} parcelas em aberto`}
                                                    {d.vencido > 0 && <span className="text-destructive-text">, {formatBRL(d.vencido)} atrasado</span>}
                                                </>
                                            }
                                            value={formatBRL(d.emAberto)}
                                            onClick={temFicha ? () => setFichaDe(d.clientId) : undefined}
                                        />
                                    );
                                })
                            )}
                            {grupos.devedoras.length > DEVEDORAS_A_VISTA && (
                                <Button variant="link" className="w-full rounded-none" onClick={() => setTodasDevedoras(!todasDevedoras)}>
                                    {todasDevedoras ? "Mostrar menos" : `Ver todas (${grupos.devedoras.length})`}
                                </Button>
                            )}
                        </SectionCard>
                    </PageGrid>

                    <SectionCard title="Parcelas" data-testid="lista-de-parcelas">
                        <div className="p-4">
                            <FilterPills<Filtro>
                                label="Filtrar parcelas"
                                options={pilulas}
                                value={filtro}
                                onChange={(id) => { setFiltroEscolhido(id); setMostrando(POR_PAGINA); }}
                            />
                        </div>
                        {isLoading ? (
                            <ListSkeleton />
                        ) : lista.length === 0 ? (
                            <EmptyState icon={filtro === "atrasadas" ? PartyPopper : Users} title={VAZIO[filtro].titulo} text={VAZIO[filtro].texto} />
                        ) : (
                            lista.slice(0, mostrando).map((p) => (
                                <ListRow
                                    key={p.id}
                                    data-testid="parcela"
                                    leading={iniciais(p.client_name || "?")}
                                    title={p.client_name || "Sem cliente"}
                                    subtitle={
                                        <>
                                            {tituloDaParcela(p)}, {prazoDaParcela(p).toLowerCase()}
                                            {p.is_deferred && p.last_deferral_reason ? ` (${p.last_deferral_reason})` : ""}
                                            {p.status === "pending" && p.amount_paid > 0 && (
                                                <span className="block">Recebido {formatBRL(p.amount_paid)} de {formatBRL(p.amount_due)}</span>
                                            )}
                                        </>
                                    }
                                    value={formatBRL(p.status === "pending" ? p.balance : p.amount_due)}
                                    tag={<ReceivableTag parcela={p} />}
                                    onClick={() => setOpenId(p.id)}
                                />
                            ))
                        )}
                        {!isLoading && lista.length > mostrando && (
                            <Button variant="link" className="w-full rounded-none" onClick={() => setMostrando(mostrando + POR_PAGINA)}>
                                Mostrar mais {Math.min(POR_PAGINA, lista.length - mostrando)}
                            </Button>
                        )}
                    </SectionCard>
                </>
            )}

            <ReceivableDetailDialog receivableId={openId} onClose={() => setOpenId(null)} />
            <ClientDetailSheet client={fichaAberta} onClose={() => setFichaDe(null)} onOpenOther={setFichaDe} />
            <ReceivableFormSheet open={formOpen} onClose={() => setFormOpen(false)} />
            <LegacyDebtSheet open={legacyOpen} onClose={() => setLegacyOpen(false)} />
        </Page>
    );
};

export default Receivables;
