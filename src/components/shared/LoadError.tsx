import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
    /** Frase já traduzida por traduzErro. */
    message: string;
    onRetry: () => void;
    /** O que não carregou, para a frase do título. Ex.: "as vendas". */
    what?: string;
    /** Dentro de um card que já tem borda, passe "rounded-none border-0". */
    className?: string;
}

/** Aviso de leitura que falhou, em uma linha. Aparece no lugar dos números, para zero nunca passar por dado real. */
export function LoadError({ message, onRetry, what, className }: Props) {
    return (
        <div role="alert" className={cn("flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-border bg-card px-4 py-3", className)}>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-destructive-soft text-destructive-text">
                <AlertTriangle className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 basis-40">
                <p className="text-base font-medium">{what ? `Não consegui carregar ${what}.` : "Não consegui carregar."}</p>
                <p className="text-sm text-muted-foreground">{message}</p>
            </div>
            <Button variant="link" size="sm" className="-mr-2 px-2" onClick={onRetry}>Tentar de novo</Button>
        </div>
    );
}
