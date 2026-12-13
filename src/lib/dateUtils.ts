/**
 * Datas do Vora: o "dia" é sempre o dia em São Paulo, nunca o dia em UTC.
 * Datas puras trafegam como texto "AAAA-MM-DD"; nada aqui depende do fuso do aparelho.
 */

const FUSO_BRASIL = "America/Sao_Paulo";

// O locale en-CA formata como AAAA-MM-DD, que é o formato que o banco usa para data pura.
const formatadorDiaBrasil = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_BRASIL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});

/** Dia de hoje em São Paulo, no formato AAAA-MM-DD. Única fonte de "hoje" do front. */
export function getTodayStringInBrazil(): string {
    return formatadorDiaBrasil.format(new Date());
}

/**
 * Converte uma data do banco para o dia em São Paulo (AAAA-MM-DD).
 * Data pura passa direto; data com hora é convertida para o fuso do Brasil.
 */
export function toBrazilDay(value: string | null | undefined): string {
    if (!value) return "";
    if (!value.includes("T") && !value.includes(" ")) return value.slice(0, 10);
    const instante = new Date(value);
    return isNaN(instante.getTime()) ? "" : formatadorDiaBrasil.format(instante);
}

/** Soma (ou subtrai) dias corridos a uma data pura AAAA-MM-DD. */
export function addDays(day: string, amount: number): string {
    const [ano, mes, dia] = day.split("-").map(Number);
    const resultado = new Date(Date.UTC(ano, mes - 1, dia + amount));
    return resultado.toISOString().slice(0, 10);
}

/** Primeiro dia do mês de uma data pura AAAA-MM-DD. */
export function startOfMonth(day: string): string {
    return `${day.slice(0, 8)}01`;
}

const formatadorHoraBrasil = new Intl.DateTimeFormat("en-GB", {
    timeZone: FUSO_BRASIL,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
});

/**
 * Transforma o dia escolhido no formulário em data com hora para o banco.
 * Sempre sai com o fuso de Brasília (-03:00) escrito, porque o banco tira o dia
 * do caixa direto deste texto: em UTC, uma venda das 23h cairia no dia seguinte.
 * Se for hoje, usa a hora atual (mantém a ordem das vendas do dia); se for outro
 * dia, usa o meio-dia.
 */
export function brazilDayToTimestamp(day: string): string {
    const hora = day === getTodayStringInBrazil() ? formatadorHoraBrasil.format(new Date()) : "12:00:00";
    return `${day}T${hora}-03:00`;
}

/** Formata data do banco (pura ou com hora) como dd/mm/aaaa, no dia de São Paulo. */
export function formatDateBR(value: string | null | undefined): string {
    const dia = toBrazilDay(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return value ? "Data inválida" : "";
    const [ano, mes, diaDoMes] = dia.split("-");
    return `${diaDoMes}/${mes}/${ano}`;
}

/** Quantos dias corridos vão de uma data pura até outra (negativo se a segunda vem antes). */
export function diffDays(from: string, to: string): number {
    const emDias = (day: string) => {
        const [ano, mes, dia] = day.split("-").map(Number);
        return Date.UTC(ano, mes - 1, dia) / 86_400_000;
    };
    return Math.round(emDias(to) - emDias(from));
}

/** Último dia de um mês "AAAA-MM", como data pura. Validade de cosmético vale até o fim do mês impresso. */
export function ultimoDiaDoMes(mes: string): string {
    const [ano, numero] = mes.split("-").map(Number);
    return new Date(Date.UTC(ano, numero, 0)).toISOString().slice(0, 10);
}

/** Soma (ou subtrai) meses a um mês "AAAA-MM". */
export function somarMeses(mes: string, quantidade: number): string {
    const [ano, numero] = mes.split("-").map(Number);
    return new Date(Date.UTC(ano, numero - 1 + quantidade, 1)).toISOString().slice(0, 7);
}

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** Nome de um mês "AAAA-MM". O ano só aparece quando não é o ano corrente. */
export function nomeDoMes(mes: string): string {
    const [ano, numero] = mes.split("-");
    const nome = MESES[Number(numero) - 1] ?? mes;
    return ano === getTodayStringInBrazil().slice(0, 4) ? nome : `${nome} de ${ano}`;
}

/** Hoje por extenso no horário de Brasília: "Domingo, 13 de dezembro". */
export function hojePorExtenso(): string {
    const texto = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO_BRASIL, weekday: "long", day: "numeric", month: "long" }).format(new Date());
    return texto.charAt(0).toUpperCase() + texto.slice(1);
}
