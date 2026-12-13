import { AlertTriangle, RotateCw } from "lucide-react";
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
export function LoadError({ message, onRetry, what = "os dados", className = "" }: Props) {
    return (
        <div
            role="alert"
            className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-8 text-center ${className}`}
        >
            <AlertTriangle className="h-6 w-6 text-destructive" />
            <div className="space-y-1">
                <p className="text-sm font-semibold">Não foi possível carregar {what}</p>
                <p className="text-sm text-muted-foreground">{message}</p>
            </div>
            <Button variant="outline" size="sm" className="gap-1.5 active:scale-95 transition-transform" onClick={onRetry}>
                <RotateCw className="h-3.5 w-3.5" /> Tentar de novo
            </Button>
        </div>
    );
}
