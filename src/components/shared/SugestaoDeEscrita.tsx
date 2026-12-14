import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { montarDicionario, sugerirCorrecao } from "@/lib/sugestao";

interface Props {
    texto: string;
    /** Nomes que ela já usa (estoque, catálogo): entram no dicionário junto com as palavras do ramo. */
    nomesConhecidos: string[];
    onUsar: (corrigido: string) => void;
}

/** "Você quis dizer Floratta Red?" logo abaixo do campo. Só troca o texto se ela tocar em Usar. */
export function SugestaoDeEscrita({ texto, nomesConhecidos, onUsar }: Props) {
    const dicionario = useMemo(() => montarDicionario(nomesConhecidos), [nomesConhecidos]);
    const [ignorado, setIgnorado] = useState<string | null>(null);
    const sugestao = texto.trim().length >= 4 ? sugerirCorrecao(texto, dicionario) : null;
    if (!sugestao || ignorado === texto) return null;

    return (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-primary/30 bg-primary-soft px-3 py-2 text-sm">
            <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0">
                Você quis dizer <strong className="font-semibold">{sugestao}</strong>?
            </span>
            <span className="ml-auto flex gap-1">
                <button type="button" className="min-h-9 rounded-full px-3 font-medium text-primary hover:bg-primary/10 active:opacity-70" onClick={() => onUsar(sugestao)}>
                    Usar
                </button>
                <button type="button" className="min-h-9 rounded-full px-3 text-muted-foreground hover:bg-muted active:opacity-70" onClick={() => setIgnorado(texto)}>
                    Não
                </button>
            </span>
        </div>
    );
}
