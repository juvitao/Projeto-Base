import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBRL } from "@/lib/financial-utils";

/** Margem sobre a venda: vendeu 100 com 30% de margem, pagou 70. */
export const custoPelaMargem = (preco: number, margem: number) => Math.round(preco * (1 - margem / 100) * 100) / 100;

interface Props {
    id: string;
    /** Preço de venda de cada: a base da conta. */
    preco: number | null;
    /** Custo atual do campo ao lado: se ela digitar outro na mão, a margem some. */
    custo: number | null;
    onCusto: (custo: number) => void;
}

/**
 * "Não sabe o custo? Sua margem: 30%": preenche o custo a partir do preço de venda.
 * Mudou o preço com margem posta, o custo é refeito.
 */
export function MargemDoCusto({ id, preco, custo, onCusto }: Props) {
    const [margem, setMargem] = useState<number | null>(null);

    // Preço mudou com a margem posta: refaz o custo
    useEffect(() => {
        if (margem == null || !preco) return;
        const calculado = custoPelaMargem(preco, margem);
        if (calculado !== custo) onCusto(calculado);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [margem, preco]);

    // Custo digitado na mão (diferente da conta): a margem deixa de valer
    useEffect(() => {
        if (margem != null && preco && custo != null && custo !== custoPelaMargem(preco, margem)) setMargem(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [custo]);

    return (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Label htmlFor={id} className="text-sm font-normal text-muted-foreground">Não sabe o custo? Sua margem:</Label>
            <div className="relative w-20">
                <Input
                    id={id}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={99}
                    step="1"
                    placeholder="30"
                    value={margem ?? ""}
                    onChange={(e) => setMargem(e.target.value === "" ? null : Math.min(99, Math.max(0, Number(e.target.value))))}
                    className="h-10 pr-7"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" aria-hidden>%</span>
            </div>
            {margem != null && (preco ? (
                <span className="tabular-nums text-primary">custo {formatBRL(custoPelaMargem(preco, margem))}</span>
            ) : (
                <span>ponha o preço de venda</span>
            ))}
        </div>
    );
}
