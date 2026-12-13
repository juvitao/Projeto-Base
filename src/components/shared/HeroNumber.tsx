import type { ReactNode } from "react";
import { Progress } from "@/components/ui/progress";
import { formatBRL } from "@/lib/financial-utils";

interface Props {
    label: string;
    /** Valor em reais. */
    value: number;
    /** Frase de apoio, embaixo do número. */
    support?: string;
    /** Meta em reais e quanto já foi feito dela. Só desenha a barra com meta maior que zero. */
    goal?: { target: number; done: number } | null;
    /** O que vem logo abaixo do número, dentro do mesmo card: a fileira de atalhos ou linhas de resumo. */
    children?: ReactNode;
    "data-testid"?: string;
}

/** Card do número principal da tela: um só por tela, sempre na cor do texto, com atalhos ou linhas embaixo. */
export function HeroNumber({ label, value, support, goal, children, "data-testid": testId }: Props) {
    const texto = formatBRL(value);
    const percentual = goal && goal.target > 0 ? Math.min(100, Math.round((goal.done / goal.target) * 100)) : null;
    return (
        <section className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card">
            <div className="space-y-1 px-4 py-4">
                <p className="text-sm font-medium text-muted-foreground">{label}</p>
                <p
                    data-testid={testId}
                    className={`tabular-nums text-foreground ${texto.length > 14 ? "text-[1.75rem] font-semibold leading-9" : "text-hero lg:text-hero-lg"}`}
                >
                    {texto}
                </p>
                {support && <p className="text-sm text-muted-foreground tabular-nums">{support}</p>}
                {goal && percentual !== null && (
                    <div className="space-y-1.5 pt-2">
                        <Progress value={percentual} className="h-1.5 rounded-full bg-muted" />
                        <p className="text-caption text-muted-foreground tabular-nums">
                            {percentual}% da meta de {formatBRL(goal.target)}
                        </p>
                    </div>
                )}
            </div>
            {children && <div className="flex flex-1 flex-col divide-y divide-border border-t border-border [&>*]:flex-1">{children}</div>}
        </section>
    );
}
