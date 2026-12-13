import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatMoneyInput, parseMoneyBR } from "@/lib/financial-utils";

interface Props extends Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type" | "inputMode"> {
    /** Valor em reais; null quando o campo está vazio. */
    value: number | null;
    onChange: (value: number | null) => void;
}

/**
 * Campo de dinheiro que aceita a vírgula brasileira ("12,50") e devolve número.
 * Guarda o texto digitado para não brigar com quem ainda está escrevendo
 * e arruma para duas casas quando o campo perde o foco.
 */
export function MoneyInput({ value, onChange, onBlur, placeholder = "0,00", className, ...rest }: Props) {
    const [text, setText] = useState(() => formatMoneyInput(value));

    // Valor trocado por fora (abrir edição, limpar formulário): o texto acompanha.
    useEffect(() => {
        setText((atual) => (parseMoneyBR(atual) === value ? atual : formatMoneyInput(value)));
    }, [value]);

    // O sistema é sempre em real: o R$ fica fixo dentro do campo, quem digita só põe o número.
    return (
        <div className="relative">
        <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">R$</span>
        <Input
            {...rest}
            className={cn("pl-10", className)}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder={placeholder}
            value={text}
            onChange={(e) => {
                const digitado = e.target.value.replace(/[^\d.,]/g, "");
                setText(digitado);
                onChange(parseMoneyBR(digitado));
            }}
            onBlur={(e) => {
                setText(formatMoneyInput(parseMoneyBR(text)));
                onBlur?.(e);
            }}
        />
        </div>
    );
}
