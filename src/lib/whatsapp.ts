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
