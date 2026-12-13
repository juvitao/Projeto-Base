import { AlertCircle, Check } from "lucide-react";
import { ListRow } from "@/components/shared/ListRow";
import { StatusTag } from "@/components/shared/StatusTag";
import { formatBRL } from "@/lib/financial-utils";
import { diffDays, formatDateBR, getTodayStringInBrazil } from "@/lib/dateUtils";
import { situacaoDaConta, type ContaPessoal } from "@/hooks/usePersonalBills";

interface Props {
    id: string;
    title: string;
    bills: ContaPessoal[];
    onOpen: (bill: ContaPessoal) => void;
}

/** Vencimento em palavras: "Venceu há 2 dias", "Vence hoje", "Vence dia 15, todo mês". */
function prazoDaConta(conta: ContaPessoal, hoje: string): string {
    if (conta.paid_at) return `Paga em ${formatDateBR(conta.paid_at)}`;
    const dias = diffDays(hoje, conta.due_date);
    const repete = conta.recurrence === "mensal" ? ", todo mês" : "";
    if (dias === -1) return `Venceu ontem${repete}`;
    if (dias < 0) return `Venceu há ${-dias} dias${repete}`;
    if (dias === 0) return `Vence hoje${repete}`;
    if (dias === 1) return `Vence amanhã${repete}`;
    const noMesDeHoje = conta.due_date.slice(0, 7) === hoje.slice(0, 7);
    return noMesDeHoje
        ? `Vence dia ${Number(conta.due_date.slice(8, 10))}${repete}`
        : `Vence em ${formatDateBR(conta.due_date).slice(0, 5)}${repete}`;
}

/** Uma faixa de contas dentro do card (Atrasadas, Esta semana, Resto do mês, Pagas). Não aparece vazia. */
export function BillsList({ id, title, bills, onOpen }: Props) {
    if (bills.length === 0) return null;
    const hoje = getTodayStringInBrazil();

    return (
        <section aria-labelledby={id} className="divide-y divide-border">
            <h3 id={id} className="bg-muted/60 px-4 py-2 text-sm font-medium text-muted-foreground">{title}</h3>
            {bills.map((conta) => {
                const situacao = situacaoDaConta(conta, hoje);
                return (
                    <ListRow
                        key={conta.id}
                        data-testid="conta-pessoal"
                        title={conta.description}
                        subtitle={prazoDaConta(conta, hoje)}
                        value={formatBRL(conta.amount)}
                        tag={
                            situacao === "atrasada" ? <StatusTag tone="perigo" icon={AlertCircle}>Atrasada</StatusTag>
                                : situacao === "paga" ? <StatusTag tone="resolvido" icon={Check}>Paga</StatusTag>
                                    : undefined
                        }
                        onClick={() => onOpen(conta)}
                    />
                );
            })}
        </section>
    );
}
