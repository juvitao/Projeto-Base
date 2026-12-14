/**
 * Meta de lucro do mês dividida pelos dias úteis (segunda a sexta).
 * A conta do dia usa o lucro até ontem: o que ela lucra hoje não muda a meta de hoje, só mostra se bateu.
 */

export interface MetaDoDia {
    meta: number;
    lucroNoMes: number;
    faltaNoMes: number;
    /** Dias de segunda a sexta de hoje até o fim do mês (hoje conta se for dia útil). */
    diasUteisRestantes: number;
    /** Quanto lucrar em cada dia útil para fechar a meta. 0 se já bateu. */
    porDia: number;
    hojeEDiaUtil: boolean;
    lucroHoje: number;
    /** Quanto falta hoje (0 se bateu ou se hoje não é dia útil). */
    faltaHoje: number;
    bateuMes: boolean;
    bateuHoje: boolean;
}

const diaDaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const eDiaUtil = (iso: string) => {
    const d = diaDaSemana(iso);
    return d >= 1 && d <= 5;
};

/** Dias de segunda a sexta de `hoje` (inclusive) até o último dia do mês. */
export function diasUteisAteOFimDoMes(hoje: string): number {
    const [a, m, d] = hoje.split("-").map(Number);
    const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
    let total = 0;
    for (let dia = d; dia <= ultimo; dia++) {
        if (eDiaUtil(`${a}-${String(m).padStart(2, "0")}-${String(dia).padStart(2, "0")}`)) total++;
    }
    return total;
}

const centavos = (v: number) => Math.round(v * 100) / 100;

export function calcularMetaDoDia(meta: number, lucroNoMes: number, lucroHoje: number, hoje: string): MetaDoDia {
    const hojeEDiaUtil = eDiaUtil(hoje);
    const diasUteisRestantes = diasUteisAteOFimDoMes(hoje);
    const lucroAteOntem = lucroNoMes - lucroHoje;
    const faltaNoInicioDoDia = Math.max(0, meta - lucroAteOntem);
    const porDia = diasUteisRestantes > 0 ? centavos(faltaNoInicioDoDia / diasUteisRestantes) : centavos(faltaNoInicioDoDia);
    const faltaNoMes = centavos(Math.max(0, meta - lucroNoMes));
    const faltaHoje = hojeEDiaUtil ? centavos(Math.max(0, porDia - lucroHoje)) : 0;
    return {
        meta,
        lucroNoMes,
        faltaNoMes,
        diasUteisRestantes,
        porDia,
        hojeEDiaUtil,
        lucroHoje,
        faltaHoje,
        bateuMes: lucroNoMes >= meta,
        bateuHoje: hojeEDiaUtil && porDia > 0 && lucroHoje >= porDia,
    };
}
