import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
    /** Frase já traduzida por traduzErro. */
    message: string;
    onRetry: () => void;
    /** O que não carregou, para a frase do título. Ex.: "as vendas". */
    what?: string;
    className?: string;
}

/** Aviso de leitura que falhou. Aparece no lugar dos números, para zero nunca passar por dado real. */
export function LoadError({ message, onRetry, what, className = "" }: Props) {
    return (
        <div
            role="alert"
            className={`flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card px-6 py-8 text-center ${className}`}
        >
            <span className="grid size-14 place-items-center rounded-full bg-destructive-soft text-destructive-text">
                <AlertTriangle className="size-6" aria-hidden />
            </span>
            <p className="text-section">{what ? `Não consegui carregar ${what}.` : "Não consegui carregar."}</p>
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button variant="link" size="sm" onClick={onRetry}>Tentar de novo</Button>
        </div>
    );
}
