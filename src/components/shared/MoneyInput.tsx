import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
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
export function MoneyInput({ value, onChange, onBlur, placeholder = "0,00", ...rest }: Props) {
    const [text, setText] = useState(() => formatMoneyInput(value));

    // Valor trocado por fora (abrir edição, limpar formulário): o texto acompanha.
    useEffect(() => {
        setText((atual) => (parseMoneyBR(atual) === value ? atual : formatMoneyInput(value)));
    }, [value]);

    return (
        <Input
            {...rest}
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
    );
}
