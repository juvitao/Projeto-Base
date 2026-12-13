import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getTodayStringInBrazil } from "@/lib/dateUtils";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const SEM_VALIDADE = "nenhum";

interface Props {
    /** Mês no formato AAAA-MM; null quando não há validade. */
    value: string | null;
    onChange: (value: string | null) => void;
    id?: string;
}

/**
 * Seletor de mês e ano da validade, como vem impresso na embalagem.
 * Escolher o mês já assume o ano corrente; "Sem validade" limpa os dois.
 */
export function MonthYearInput({ value, onChange, id }: Props) {
    const anoAtual = Number(getTodayStringInBrazil().slice(0, 4));
    const [ano, mes] = value ? value.split("-") : [String(anoAtual), ""];
    // Um ano para trás (produto já vencido na prateleira) e oito para a frente
    const anos = Array.from({ length: 10 }, (_, i) => String(anoAtual - 1 + i));
    if (!anos.includes(ano)) anos.unshift(ano);

    return (
        <div className="grid grid-cols-[1fr_6rem] gap-2">
            <Select
                value={mes || SEM_VALIDADE}
                onValueChange={(novo) => onChange(novo === SEM_VALIDADE ? null : `${ano}-${novo}`)}
            >
                <SelectTrigger id={id} aria-label="Mês da validade"><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value={SEM_VALIDADE}>Sem validade</SelectItem>
                    {MESES.map((nome, i) => (
                        <SelectItem key={nome} value={String(i + 1).padStart(2, "0")}>{nome}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <Select value={ano} onValueChange={(novo) => onChange(`${novo}-${mes}`)} disabled={!mes}>
                <SelectTrigger aria-label="Ano da validade"><SelectValue /></SelectTrigger>
                <SelectContent>
                    {anos.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                </SelectContent>
            </Select>
        </div>
    );
}
