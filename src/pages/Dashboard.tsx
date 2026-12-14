import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Check, HandCoins, Target, NotebookPen, PackageCheck, PackagePlus, PartyPopper, Plus, ShoppingBag, UserPlus, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useDashboardData } from "@/hooks/useDashboardData";
import { prazoDaParcela, useReceivables } from "@/hooks/useReceivables";
import { useSales } from "@/hooks/useSales";
import { useInventory } from "@/hooks/useInventory";
import { formatBRL, getPaymentLabel } from "@/lib/financial-utils";
import { formatDateBR, getTodayStringInBrazil, hojePorExtenso } from "@/lib/dateUtils";
import { Page, PageGrid } from "@/components/shared/Page";
import { HeroNumber } from "@/components/shared/HeroNumber";
import { QuickActions } from "@/components/shared/QuickActions";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow, iniciais } from "@/components/shared/ListRow";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusTag } from "@/components/shared/StatusTag";
import { LoadError } from "@/components/shared/LoadError";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { ReceivableTag } from "@/components/receivables/ReceivableTag";
import { ReceivableDetailDialog } from "@/components/receivables/ReceivableDetailDialog";
import { ClientFormDialog } from "@/components/clients/ClientFormDialog";
import { StockEntryDialog } from "@/components/stock/StockEntryDialog";
import { StockTags } from "@/components/stock/StockTags";
import { calcularMetaDoDia } from "@/lib/metaDeLucro";

/** Quantas linhas cada lista mostra no Início antes do "Ver todas". */
const LINHAS_A_VISTA = 3;

const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

/** Início: como está o dia e o que fazer agora. Um número grande, atalhos e listas curtas, tudo em cards. */
const Dashboard = () => {
    const navigate = useNavigate();
    const { profile } = useAuth();
    const { resumo, isLoading, error, refetch } = useDashboardData();
    const cobrancas = useReceivables();
    const vendas = useSales();
    const estoque = useInventory();
    const [parcelaAberta, setParcelaAberta] = useState<string | null>(null);
    const [novoCliente, setNovoCliente] = useState(false);
    const [entrada, setEntrada] = useState(false);
    const hoje = getTodayStringInBrazil();

    // Quem cobrar hoje: o que já venceu e o que vence hoje. Parcela adiada só volta na nova data.
    const cobrarHoje = useMemo(() => {
        const lista = cobrancas.receivables.filter((p) => p.status === "pending" && (p.is_overdue || p.due_date === hoje));
        const atrasadas = lista.filter((p) => p.is_overdue);
        const clientesAtrasadas = new Set(atrasadas.map((p) => p.client_id ?? p.client_name)).size;
        return { lista, clientesAtrasadas };
    }, [cobrancas.receivables, hoje]);

    const ultimasVendas = useMemo(() => vendas.sales.filter((v) => v.status === "active").slice(0, LINHAS_A_VISTA), [vendas.sales]);

    // O mesmo critério da tela de Estoque: aviso de pouco estoque ou de validade, ambos calculados no banco
    const acabando = useMemo(
        () => estoque.inventory.filter((i) => !i.archived_at && (i.is_low_stock || i.expiry_status !== "ok")),
        [estoque.inventory],
    );

    const meta = profile?.monthly_goal ?? 0;
    const metaDeLucro = profile?.monthly_profit_goal ?? 0;
    const doDia = resumo && metaDeLucro > 0 ? calcularMetaDoDia(metaDeLucro, resumo.lucroDoMes, resumo.lucroHoje, hoje) : null;

    let contasPessoais = "Nenhuma conta esta semana";
    if (resumo && resumo.contasDaSemana > 0) contasPessoais = resumo.contasDaSemana === 1 ? "1 vence esta semana" : `${resumo.contasDaSemana} vencem esta semana`;
    else if (resumo && resumo.contasVencidas > 0) contasPessoais = plural(resumo.contasVencidas, "conta atrasada", "contas atrasadas");

    return (
        <Page title="Início" subtitle={hojePorExtenso()}>
            {error ? (
                <LoadError message={error} onRetry={() => refetch()} />
            ) : isLoading || !resumo ? (
                <PageGrid>
                    <Skeleton className="h-64 w-full rounded-2xl" />
                    <Skeleton className="h-64 w-full rounded-2xl" />
                </PageGrid>
            ) : (
                <PageGrid>
                    <HeroNumber
                        label="Vendi hoje"
                        value={resumo.vendidoHoje}
                        support={`${resumo.margemHoje != null ? `Lucro de hoje ${formatBRL(resumo.lucroHoje)}, margem de ${resumo.margemHoje.toLocaleString("pt-BR")}%. ` : ""}${formatBRL(resumo.vendidoNoMes)} no mês`}
                        goal={meta > 0 ? { target: meta, done: resumo.vendidoNoMes } : null}
                        data-testid="vendi-hoje"
                    >
                        <QuickActions
                            items={[
                                { label: "Receber", icon: HandCoins, to: "/receivables" },
                                { label: "Novo cliente", icon: UserPlus, onClick: () => setNovoCliente(true) },
                                { label: "Entrada", icon: PackagePlus, onClick: () => setEntrada(true) },
                                { label: "Anotar", icon: NotebookPen, to: "/notes" },
                            ]}
                        />
                    </HeroNumber>

                    <SectionCard title="Meta de lucro" linkTo="/settings" linkLabel={doDia ? "Mudar meta" : "Definir meta"} data-testid="meta-de-lucro">
                        {!doDia ? (
                            <EmptyState icon={Target} title="Defina quanto quer lucrar no mês" text="O Início mostra quanto lucrar por dia, de segunda a sexta." />
                        ) : (
                            <div className="space-y-4 p-4">
                                <div>
                                    <div className="flex items-baseline justify-between gap-3">
                                        <p className="text-sm text-muted-foreground">Lucro no mês</p>
                                        <p className="text-sm text-muted-foreground tabular-nums">meta {formatBRL(doDia.meta)}</p>
                                    </div>
                                    <p className="text-2xl font-semibold tabular-nums">{formatBRL(doDia.lucroNoMes)}</p>
                                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                                        <div className="h-full origin-left rounded-full bg-primary transition-transform" style={{ transform: `scaleX(${Math.min(1, Math.max(0, doDia.lucroNoMes / doDia.meta))})` }} />
                                    </div>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        {doDia.bateuMes ? "Meta do mês batida!" : `Faltam ${formatBRL(doDia.faltaNoMes)} em ${plural(doDia.diasUteisRestantes, "dia útil", "dias úteis")}`}
                                    </p>
                                </div>
                                {!doDia.bateuMes && (
                                    <div className="rounded-xl border border-border p-3">
                                        <div className="flex items-baseline justify-between gap-3">
                                            <p className="text-sm font-medium">Lucrar por dia (seg. a sex.)</p>
                                            <p className="text-base font-semibold tabular-nums" data-testid="lucro-por-dia">{formatBRL(doDia.porDia)}</p>
                                        </div>
                                        {!doDia.hojeEDiaUtil ? (
                                            <p className="mt-1 text-sm text-muted-foreground">Hoje é fim de semana: não conta para a meta. Lucro de hoje: {formatBRL(doDia.lucroHoje)}.</p>
                                        ) : doDia.bateuHoje ? (
                                            <p className="mt-1 flex items-center gap-1 text-sm text-primary" data-testid="meta-hoje"><Check className="size-4" aria-hidden /> Bateu a meta de hoje: lucrou {formatBRL(doDia.lucroHoje)}</p>
                                        ) : (
                                            <p className="mt-1 text-sm text-muted-foreground" data-testid="meta-hoje">
                                                Hoje: lucrou {formatBRL(doDia.lucroHoje)}, <span className="font-medium text-foreground">faltam {formatBRL(doDia.faltaHoje)}</span>
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </SectionCard>

                    {resumo.semClientes ? (
                        <SectionCard title="Primeiro passo">
                            <EmptyState
                                icon={Users}
                                title="Comece cadastrando sua primeira cliente"
                                text="Depois é só registrar a venda."
                                action={
                                    <Button size="sm" onClick={() => setNovoCliente(true)}>
                                        <Plus /> Novo cliente
                                    </Button>
                                }
                            />
                        </SectionCard>
                    ) : (
                        <>
                            <SectionCard title="Cobrar hoje" linkTo="/receivables" data-testid="cobrar-hoje">
                                {cobrancas.error ? (
                                    <LoadError message={cobrancas.error} onRetry={() => cobrancas.refetch()} className="rounded-none border-0" />
                                ) : cobrancas.isLoading ? (
                                    <ListSkeleton />
                                ) : cobrarHoje.lista.length === 0 ? (
                                    <EmptyState icon={PartyPopper} title="Ninguém para cobrar hoje" />
                                ) : (
                                    <>
                                        {resumo.atrasado > 0 && (
                                            <p className="flex min-h-14 items-center gap-2 px-4 text-base" data-testid="total-atrasado">
                                                <AlertCircle className="size-5 shrink-0 text-destructive-text" aria-hidden />
                                                <span>
                                                    <span className="font-semibold tabular-nums">{formatBRL(resumo.atrasado)}</span> atrasado, de{" "}
                                                    {plural(cobrarHoje.clientesAtrasadas, "cliente", "clientes")}
                                                </span>
                                            </p>
                                        )}
                                        {cobrarHoje.lista.slice(0, LINHAS_A_VISTA).map((p) => (
                                            <ListRow
                                                key={p.id}
                                                data-testid="cobranca-de-hoje"
                                                leading={iniciais(p.client_name)}
                                                title={p.client_name || "Sem cliente"}
                                                subtitle={p.is_overdue ? prazoDaParcela(p) : "Vence hoje"}
                                                value={formatBRL(p.balance)}
                                                tag={<ReceivableTag parcela={p} />}
                                                onClick={() => setParcelaAberta(p.id)}
                                            />
                                        ))}
                                    </>
                                )}
                            </SectionCard>

                            <SectionCard title="Loja em resumo" linkTo="/financial" linkLabel="Ver a loja">
                                <ListRow title="A receber" value={formatBRL(resumo.aReceber)} to="/receivables" data-testid="linha-a-receber" />
                                <ListRow
                                    title="Lucro de hoje"
                                    subtitle={resumo.margemHoje == null ? "Sem venda hoje" : `Margem de ${resumo.margemHoje.toLocaleString("pt-BR")}%`}
                                    value={formatBRL(resumo.lucroHoje)}
                                    to="/sales"
                                    data-testid="linha-lucro-hoje"
                                />
                                <ListRow
                                    title="Lucro do mês"
                                    subtitle={resumo.margemDoMes == null ? undefined : `Margem de ${resumo.margemDoMes.toLocaleString("pt-BR")}%`}
                                    value={formatBRL(resumo.lucroDoMes)}
                                    to="/financial"
                                    data-testid="linha-lucro"
                                />
                                {resumo.vendasSemCusto > 0 && (
                                    <ListRow
                                        title={resumo.vendasSemCusto === 1 ? "1 venda sem custo" : `${resumo.vendasSemCusto} vendas sem custo`}
                                        subtitle="Ponha quanto pagou para o lucro ficar certo"
                                        tag={<StatusTag tone="atencao" icon={AlertCircle}>Falta custo</StatusTag>}
                                        to="/sales"
                                        data-testid="linha-sem-custo"
                                    />
                                )}
                                <ListRow title="Gastos do mês" value={formatBRL(resumo.gastosDoMes)} to="/financial" data-testid="linha-gastos" />
                            </SectionCard>

                            <SectionCard title="Últimas vendas" linkTo="/sales" data-testid="ultimas-vendas">
                                {vendas.error ? (
                                    <LoadError what="as vendas" message={vendas.error} onRetry={() => vendas.refetch()} className="rounded-none border-0" />
                                ) : vendas.isLoading ? (
                                    <ListSkeleton />
                                ) : ultimasVendas.length === 0 ? (
                                    <EmptyState icon={ShoppingBag} title="Nenhuma venda ainda" text="A primeira venda aparece aqui." />
                                ) : (
                                    ultimasVendas.map((v) => (
                                        <ListRow
                                            key={v.id}
                                            leading={iniciais(v.client_name ?? "")}
                                            title={v.client_name || "Sem cliente"}
                                            subtitle={`${v.sale_day === hoje ? "Hoje" : formatDateBR(v.sale_day)}, ${v.payment_method === "fiado" ? "fiado" : getPaymentLabel(v.payment_method).toLowerCase()}`}
                                            value={formatBRL(v.total_amount)}
                                            to="/sales"
                                            data-testid="ultima-venda"
                                        />
                                    ))
                                )}
                            </SectionCard>

                            <SectionCard
                                title="Acabando no estoque"
                                linkTo={`/stock?filtro=${resumo.estoqueAcabando > 0 || resumo.estoqueVencendo === 0 ? "acabando" : "vencendo"}`}
                                linkLabel="Ver estoque"
                                data-testid="acabando-no-estoque"
                            >
                                {estoque.error ? (
                                    <LoadError what="o estoque" message={estoque.error} onRetry={estoque.refetch} className="rounded-none border-0" />
                                ) : estoque.isLoading ? (
                                    <ListSkeleton />
                                ) : acabando.length === 0 ? (
                                    <EmptyState icon={PackageCheck} title="Nada acabando nem vencendo" />
                                ) : (
                                    acabando.slice(0, LINHAS_A_VISTA).map((i) => (
                                        <ListRow
                                            key={i.id}
                                            title={i.product_name}
                                            subtitle={i.quantity === 1 ? "Resta 1" : `Restam ${i.quantity}`}
                                            tag={<StockTags item={i} />}
                                            to={`/stock?filtro=${i.is_low_stock ? "acabando" : "vencendo"}`}
                                            data-testid="linha-estoque"
                                        />
                                    ))
                                )}
                            </SectionCard>

                            <SectionCard title="Pessoal" linkTo="/personal" linkLabel="Ver contas">
                                <ListRow
                                    leading={<Wallet aria-hidden />}
                                    title="Minhas contas"
                                    subtitle={contasPessoais}
                                    value={resumo.contasDaSemana > 0 ? formatBRL(resumo.totalContasDaSemana) : undefined}
                                    tag={resumo.contasVencidas > 0 ? <StatusTag tone="perigo" icon={AlertCircle}>Atrasado</StatusTag> : undefined}
                                    to="/personal"
                                    data-testid="linha-contas-pessoais"
                                />
                                <ListRow leading={<NotebookPen aria-hidden />} title="Anotações" subtitle="Lembretes e afazeres" to="/notes" />
                            </SectionCard>
                        </>
                    )}
                </PageGrid>
            )}

            <ReceivableDetailDialog receivableId={parcelaAberta} onClose={() => setParcelaAberta(null)} />
            <ClientFormDialog
                open={novoCliente}
                onClose={() => setNovoCliente(false)}
                onUseExisting={() => navigate("/clients")}
                useExistingLabel="Ver em Clientes"
            />
            {entrada && <StockEntryDialog onClose={() => setEntrada(false)} />}
        </Page>
    );
};

export default Dashboard;
