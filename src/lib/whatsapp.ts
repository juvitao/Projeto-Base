import { formatBRL } from "@/lib/financial-utils";
import { formatDateBR } from "@/lib/dateUtils";

/**
 * Cobrança pelo WhatsApp sem integração: só um link wa.me com a mensagem pronta.
 * Quem envia é a revendedora, do aparelho dela.
 */

/** Texto padrão da cobrança de uma parcela. O de Configurações (charge_message_template) substitui este. */
export const MODELO_COBRANCA_PADRAO =
    "Oi, {nome}! Tudo bem? Passando para lembrar da sua parcela de {valor}, que {situacao} dia {vencimento}. Qualquer coisa me chama!";

/**
 * Telefone no formato que o wa.me aceita: só dígitos, com 55 na frente.
 * Devolve null quando o número não serve (o botão fica desabilitado com o motivo).
 */
export function telefoneParaWhatsApp(telefone: string | null | undefined): string | null {
    const digitos = (telefone ?? "").replace(/\D/g, "").replace(/^0+/, "");
    if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
    if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith("55")) return digitos;
    return null;
}

/** Link que abre a conversa com a mensagem escrita. Null quando o telefone não serve. */
export function linkWhatsApp(telefone: string | null | undefined, mensagem: string): string | null {
    const numero = telefoneParaWhatsApp(telefone);
    return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}` : null;
}

function primeiroNome(nome: string | null | undefined): string {
    return (nome ?? "").trim().split(/\s+/)[0] || "tudo bem";
}

interface DadosDaParcela {
    nome: string | null | undefined;
    saldo: number;
    vencimento: string;
    vencida: boolean;
    /** Texto de Configurações; vazio usa o padrão. */
    modelo?: string | null;
}

/** Mensagem de uma parcela: primeiro nome, saldo, vencimento, com "vence" ou "venceu". */
export function mensagemDaParcela({ nome, saldo, vencimento, vencida, modelo }: DadosDaParcela): string {
    return (modelo?.trim() || MODELO_COBRANCA_PADRAO)
        .replace(/\{nome\}/g, primeiroNome(nome))
        .replace(/\{valor\}/g, formatBRL(saldo))
        .replace(/\{situacao\}/g, vencida ? "venceu" : "vence")
        .replace(/\{vencimento\}/g, formatDateBR(vencimento).slice(0, 5));
}

/** Mensagem do total da cliente: o que está em aberto e, se houver, quanto já venceu. */
export function mensagemDaCliente({ nome, emAberto, vencido }: { nome: string | null | undefined; emAberto: number; vencido: number }): string {
    const atraso = vencido > 0 ? `, sendo ${formatBRL(vencido)} já vencido` : "";
    return `Oi, ${primeiroNome(nome)}! Tudo bem? Passando para lembrar que você tem ${formatBRL(emAberto)} em aberto comigo${atraso}. Qualquer coisa me chama!`;
}

export interface ResumoDaVenda {
    nome: string | null | undefined;
    data: string;
    itens: { name: string; quantity: number; unit_price: number }[];
    desconto: number;
    total: number;
    forma: string;
    entrada: number;
    formaDaEntrada: string | null;
    parcelas: { amount: number; due_date: string }[];
}

const FORMAS: Record<string, string> = { dinheiro: "Dinheiro", pix: "Pix", debito: "Débito", credito: "Crédito", fiado: "Fiado" };

/** Comprovante da venda para mandar à cliente: um produto por linha, total e como ficou o pagamento. */
export function mensagemDaVenda(v: ResumoDaVenda): string {
    const linhas = [
        `Oi, ${primeiroNome(v.nome)}! Segue o resumo da sua compra de ${formatDateBR(v.data)}:`,
        "",
        ...v.itens.map((i) => `• ${i.quantity}x ${i.name}: ${formatBRL(i.quantity * i.unit_price)}`),
        "",
    ];
    if (v.desconto > 0) linhas.push(`Desconto: ${formatBRL(v.desconto)}`);
    linhas.push(`*Total: ${formatBRL(v.total)}*`);
    if (v.forma !== "fiado") {
        linhas.push(`Pagamento: ${FORMAS[v.forma] ?? v.forma}, à vista`);
    } else {
        if (v.entrada > 0) linhas.push(`Entrada: ${formatBRL(v.entrada)} no ${FORMAS[v.formaDaEntrada ?? ""] ?? "pagamento"}`);
        const p = v.parcelas;
        if (p.length > 0) {
            const iguais = p.every((x) => Math.abs(x.amount - p[0].amount) < 0.02);
            linhas.push(
                p.length === 1
                    ? `Restante: ${formatBRL(p[0].amount)} para ${formatDateBR(p[0].due_date)}`
                    : iguais
                        ? `Parcelado em ${p.length}x de ${formatBRL(p[0].amount)}`
                        : `Parcelado em ${p.length}x`,
            );
            if (p.length > 1) {
                linhas.push("", "Vencimentos:");
                p.forEach((x, n) => linhas.push(`${n + 1}ª: ${formatDateBR(x.due_date)}, ${formatBRL(x.amount)}`));
            }
        }
    }
    linhas.push("", "Obrigada pela compra! 💖");
    return linhas.join("\n");
}
