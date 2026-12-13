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
    "data-testid"?: string;
}

/** Número principal da tela: um só, sem card, sempre na cor do texto. */
export function HeroNumber({ label, value, support, goal, "data-testid": testId }: Props) {
    const texto = formatBRL(value);
    const percentual = goal && goal.target > 0 ? Math.min(100, Math.round((goal.done / goal.target) * 100)) : null;
    return (
        <div className="space-y-1">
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
    );
}
