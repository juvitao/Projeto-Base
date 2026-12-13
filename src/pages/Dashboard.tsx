import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, HandCoins, NotebookPen, PackagePlus, PartyPopper, Plus, UserPlus, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useDashboardData } from "@/hooks/useDashboardData";
import { prazoDaParcela, useReceivables } from "@/hooks/useReceivables";
import { formatBRL } from "@/lib/financial-utils";
import { getTodayStringInBrazil } from "@/lib/dateUtils";
import { HeroNumber } from "@/components/shared/HeroNumber";
import { QuickActions } from "@/components/shared/QuickActions";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow, iniciais } from "@/components/shared/ListRow";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusTag } from "@/components/shared/StatusTag";
import { LoadError } from "@/components/shared/LoadError";
import { ReceivableTag } from "@/components/receivables/ReceivableTag";
import { ReceivableDetailDialog } from "@/components/receivables/ReceivableDetailDialog";
import { ClientFormDialog } from "@/components/clients/ClientFormDialog";
import { StockEntryDialog } from "@/components/stock/StockEntryDialog";

/** Quantas cobranças cabem no Início antes do "Ver todas". */
const COBRANCAS_A_VISTA = 3;

const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

/** Início: como está o dia e o que fazer agora. Um número grande, atalhos e listas curtas. */
const Dashboard = () => {
    const navigate = useNavigate();
    const { profile } = useAuth();
    const { resumo, isLoading, error, refetch } = useDashboardData();
    const cobrancas = useReceivables();
    const [parcelaAberta, setParcelaAberta] = useState<string | null>(null);
    const [novoCliente, setNovoCliente] = useState(false);
    const [entrada, setEntrada] = useState(false);

    // Quem cobrar hoje: o que já venceu e o que vence hoje. Parcela adiada só volta na nova data.
    const cobrarHoje = useMemo(() => {
        const hoje = getTodayStringInBrazil();
        const lista = cobrancas.receivables.filter((p) => p.status === "pending" && (p.is_overdue || p.due_date === hoje));
        const atrasadas = lista.filter((p) => p.is_overdue);
        const clientesAtrasadas = new Set(atrasadas.map((p) => p.client_id ?? p.client_name)).size;
        return { lista, clientesAtrasadas };
    }, [cobrancas.receivables]);

    const primeiroNome = profile?.business_name?.trim().split(/\s+/)[0];
    const meta = profile?.monthly_goal ?? 0;

    const estoque = resumo
        ? [
            resumo.estoqueAcabando > 0 ? `${resumo.estoqueAcabando} acabando` : "",
            resumo.estoqueVencendo > 0 ? `${resumo.estoqueVencendo} vencendo` : "",
        ].filter(Boolean).join(", ")
        : "";

    let contasPessoais = "Nenhuma conta esta semana";
    if (resumo && resumo.contasDaSemana > 0) contasPessoais = resumo.contasDaSemana === 1 ? "1 vence esta semana" : `${resumo.contasDaSemana} vencem esta semana`;
    else if (resumo && resumo.contasVencidas > 0) contasPessoais = plural(resumo.contasVencidas, "conta atrasada", "contas atrasadas");

    return (
        <div className="space-y-6">
            <h1 className="flex min-h-14 items-center text-title">{primeiroNome ? `Oi, ${primeiroNome}` : "Oi"}</h1>

            {error ? (
                <LoadError message={error} onRetry={() => refetch()} />
            ) : isLoading || !resumo ? (
                <div className="space-y-6" aria-busy="true" aria-label="Carregando o resumo">
                    <div className="space-y-2">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-10 w-40" />
                        <Skeleton className="h-4 w-32" />
                    </div>
                    <Skeleton className="h-24 w-full max-w-[400px] rounded-2xl" />
                    <Skeleton className="h-48 w-full rounded-2xl" />
                </div>
            ) : (
                <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
                    <div className="min-w-0 space-y-6">
                        <HeroNumber
                            label="Vendi hoje"
                            value={resumo.vendidoHoje}
                            support={`${formatBRL(resumo.vendidoNoMes)} no mês`}
                            goal={meta > 0 ? { target: meta, done: resumo.vendidoNoMes } : null}
                            data-testid="vendi-hoje"
                        />

                        <QuickActions
                            items={[
                                { label: "Receber", icon: HandCoins, to: "/receivables" },
                                { label: "Novo cliente", icon: UserPlus, onClick: () => setNovoCliente(true) },
                                { label: "Entrada", icon: PackagePlus, onClick: () => setEntrada(true) },
                                { label: "Anotar", icon: NotebookPen, to: "/notes" },
                            ]}
                        />

                        {resumo.semClientes ? (
                            <div className="overflow-hidden rounded-2xl border border-border bg-card">
                                <EmptyState
                                    icon={Users}
                                    title="Comece cadastrando sua primeira cliente"
                                    text="Depois é só registrar a venda."
                                    action={
                                        <Button onClick={() => setNovoCliente(true)}>
                                            <Plus /> Novo cliente
                                        </Button>
                                    }
                                />
                            </div>
                        ) : (
                            <SectionCard title="Cobrar hoje" linkTo="/receivables" data-testid="cobrar-hoje">
                                {cobrancas.error ? (
                                    <LoadError message={cobrancas.error} onRetry={() => cobrancas.refetch()} className="rounded-none border-0" />
                                ) : cobrancas.isLoading ? (
                                    <div className="space-y-3 p-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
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
                                        {cobrarHoje.lista.slice(0, COBRANCAS_A_VISTA).map((p) => (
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
                        )}
                    </div>

                    {!resumo.semClientes && (
                        <div className="min-w-0 space-y-6">
                            <SectionCard title="Loja">
                                <ListRow title="A receber" value={formatBRL(resumo.aReceber)} to="/receivables" data-testid="linha-a-receber" />
                                <ListRow title="Lucro do mês" value={formatBRL(resumo.lucroDoMes)} to="/financial" data-testid="linha-lucro" />
                                {estoque && (
                                    <ListRow
                                        title="Estoque"
                                        subtitle={estoque}
                                        to={`/stock?filtro=${resumo.estoqueAcabando > 0 ? "acabando" : "vencendo"}`}
                                        data-testid="linha-estoque"
                                    />
                                )}
                            </SectionCard>

                            <div className="border-t border-border pt-4">
                                <SectionCard title="Pessoal">
                                    <ListRow
                                        leading={<Wallet aria-hidden />}
                                        title="Minhas contas"
                                        subtitle={contasPessoais}
                                        value={resumo.contasDaSemana > 0 ? formatBRL(resumo.totalContasDaSemana) : undefined}
                                        tag={resumo.contasVencidas > 0 ? <StatusTag tone="perigo" icon={AlertCircle}>Atrasado</StatusTag> : undefined}
                                        to="/personal"
                                        data-testid="linha-contas-pessoais"
                                    />
                                </SectionCard>
                            </div>
                        </div>
                    )}
                </div>
            )}

            <ReceivableDetailDialog receivableId={parcelaAberta} onClose={() => setParcelaAberta(null)} />
            <ClientFormDialog
                open={novoCliente}
                onClose={() => setNovoCliente(false)}
                onUseExisting={() => navigate("/clients")}
                useExistingLabel="Ver em Clientes"
            />
            {entrada && <StockEntryDialog onClose={() => setEntrada(false)} />}
        </div>
    );
};

export default Dashboard;
