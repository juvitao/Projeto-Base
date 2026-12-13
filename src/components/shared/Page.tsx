import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { useIsDesktop } from "@/hooks/useIsDesktop";

interface Props {
    /** Nome da tela, igual ao do menu. */
    title: string;
    /** Uma frase curta que diz para que a tela serve. */
    subtitle?: string;
    /** O botão principal da tela (um só). No computador fica à direita do título; no celular, em largura total logo acima da barra inferior. */
    action?: ReactNode;
    /** Em subtela: rota para onde a seta de voltar leva. */
    backTo?: string;
    /** Em tela de vários passos: a seta de voltar chama esta função em vez de trocar de rota. */
    onBack?: () => void;
    children: ReactNode;
}

/**
 * Moldura de toda tela: cabeçalho único (título, frase e ação principal) e o conteúdo
 * com um espaçamento só entre os blocos. A largura vem da casca (DashboardLayout).
 */
const CLASSE_DA_SETA = "-ml-2 grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function Page({ title, subtitle, action, backTo, onBack, children }: Props) {
    const computador = useIsDesktop();
    return (
        <div className={cn("space-y-4", action && "max-lg:pb-[72px]")}>
            <header className="flex min-h-[72px] items-center justify-between gap-4 rounded-2xl border border-border bg-card px-4 py-3">
                <div className="flex min-w-0 items-center gap-1">
                    {onBack ? (
                        <button type="button" onClick={onBack} aria-label="Voltar" className={CLASSE_DA_SETA}>
                            <ArrowLeft className="size-5" aria-hidden />
                        </button>
                    ) : backTo && (
                        <Link to={backTo} aria-label="Voltar" className={CLASSE_DA_SETA}>
                            <ArrowLeft className="size-5" aria-hidden />
                        </Link>
                    )}
                    <div className="min-w-0">
                        <h1 className="text-title">{title}</h1>
                        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
                    </div>
                </div>
                {action && computador && <div className="shrink-0">{action}</div>}
            </header>

            {children}

            {action && !computador && (
                <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 border-t border-border bg-card px-4 pb-4 pt-2 [&>*]:w-full">
                    {action}
                </div>
            )}
        </div>
    );
}

/**
 * Grade do conteúdo: uma coluna no celular e duas colunas iguais no computador.
 * Cada filho direto é um card; os dois de cada linha ficam com a mesma altura.
 */
export function PageGrid({ children, className }: { children: ReactNode; className?: string }) {
    return <div className={cn("grid gap-4 lg:grid-cols-2", className)}>{children}</div>;
}

/**
 * Tela de lista: no computador a lista ocupa dois terços e os cards de apoio ficam na coluna ao lado,
 * alinhados no topo. No celular vira uma coluna só, com a lista primeiro.
 */
export function PageSplit({ main, aside }: { main: ReactNode; aside: ReactNode }) {
    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
            <div className="min-w-0 space-y-4">{main}</div>
            <div className="min-w-0 space-y-4">{aside}</div>
        </div>
    );
}
