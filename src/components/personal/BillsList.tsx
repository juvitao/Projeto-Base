import { AlertCircle, Check, ChevronRight } from "lucide-react";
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

/** Um bloco de contas (Atrasadas, Esta semana, Resto do mês, Pagas). Não aparece vazio. */
export function BillsList({ id, title, bills, onOpen }: Props) {
    if (bills.length === 0) return null;
    const hoje = getTodayStringInBrazil();

    return (
        <section className="space-y-2" aria-labelledby={id}>
            <h2 id={id} className="text-section">{title}</h2>
            <div className="divide-y rounded-2xl border border-border bg-card overflow-hidden">
                {bills.map((conta) => {
                    const situacao = situacaoDaConta(conta, hoje);
                    return (
                        <button
                            key={conta.id}
                            type="button"
                            data-testid="conta-pessoal"
                            onClick={() => onOpen(conta)}
                            className="flex w-full items-center gap-3 p-3 text-left hover:bg-muted/50 active:bg-muted"
                        >
                            <div className="min-w-0 flex-1">
                                <p className="line-clamp-2 break-words text-sm font-medium">{conta.description}</p>
                                <p className="truncate text-caption text-muted-foreground">{prazoDaConta(conta, hoje)}</p>
                            </div>
                            <div className="shrink-0 space-y-1 text-right">
                                <p className="text-sm font-semibold tabular-nums">{formatBRL(conta.amount)}</p>
                                {situacao === "atrasada" && (
                                    <span className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full bg-destructive-soft px-2.5 text-caption font-medium text-destructive-text">
                                        <AlertCircle className="h-3.5 w-3.5" /> Atrasada
                                    </span>
                                )}
                                {situacao === "paga" && (
                                    <span className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full bg-primary-soft px-2.5 text-caption font-medium text-primary">
                                        <Check className="h-3.5 w-3.5" /> Paga
                                    </span>
                                )}
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </button>
                    );
                })}
            </div>
        </section>
    );
}
