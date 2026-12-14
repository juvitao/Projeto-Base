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

interface VendaParaRelatorio {
    id: string;
    sale_day: string | null;
    total_amount: number;
    payment_method: string;
    status: string;
    items: { name: string; quantity: number; unit_price: number }[];
}

interface ParcelaParaRelatorio {
    sale_id: string | null;
    installment_number: number | null;
    products: string | null;
    amount_due: number;
    amount_paid: number;
    balance: number;
    due_date: string;
    status: "pending" | "paid" | "cancelled";
    is_overdue: boolean;
}

function linhaDaParcela(p: ParcelaParaRelatorio, n: number): string {
    const num = `${p.installment_number ?? n + 1}ª`;
    const quando = formatDateBR(p.due_date);
    if (p.status === "paid") return `✅ ${num}, ${quando}: ${formatBRL(p.amount_due)} paga`;
    const parcial = p.amount_paid > 0 ? ` (pagou ${formatBRL(p.amount_paid)}, falta ${formatBRL(p.balance)})` : "";
    return `${p.is_overdue ? "⏰" : "▫️"} ${num}, ${quando}: ${formatBRL(p.amount_due)}${p.is_overdue ? " venceu" : " a vencer"}${parcial}`;
}

/**
 * Relatório de cobrança: para cada compra com algo em aberto, os produtos, o total e cada parcela
 * (paga, vencida ou a vencer). Dívida sem venda (planilha, fiado avulso, reparcelamento) vem junta no fim.
 */
export function relatorioDeCobranca(nome: string | null | undefined, vendas: VendaParaRelatorio[], parcelas: ParcelaParaRelatorio[]): string {
    const validas = parcelas.filter((p) => p.status !== "cancelled");
    const emAberto = validas.filter((p) => p.status === "pending");
    const total = emAberto.reduce((s, p) => s + p.balance, 0);
    const vencido = emAberto.filter((p) => p.is_overdue).reduce((s, p) => s + p.balance, 0);
    const linhas = [`Oi, ${primeiroNome(nome)}! Tudo bem? Segue o resumo do que está em aberto comigo:`];

    const idsComAberto = new Set(emAberto.map((p) => p.sale_id));
    for (const v of vendas) {
        if (v.status !== "active" || !idsComAberto.has(v.id)) continue;
        const daVenda = validas.filter((p) => p.sale_id === v.id).sort((a, b) => a.due_date.localeCompare(b.due_date));
        linhas.push("", `🛍️ Compra de ${v.sale_day ? formatDateBR(v.sale_day) : "data não informada"}`);
        v.items.forEach((i) => linhas.push(`• ${i.quantity}x ${i.name}: ${formatBRL(i.quantity * i.unit_price)}`));
        linhas.push(`Total da compra: ${formatBRL(v.total_amount)}`, "Parcelas:");
        daVenda.forEach((p, n) => linhas.push(linhaDaParcela(p, n)));
    }

    const semVenda = validas.filter((p) => !p.sale_id || !vendas.some((v) => v.id === p.sale_id && v.status === "active"));
    if (semVenda.some((p) => p.status === "pending")) {
        const produtos = [...new Set(semVenda.map((p) => p.products?.trim()).filter(Boolean))].join(", ");
        linhas.push("", "📋 Compras anteriores");
        if (produtos) linhas.push(produtos.length > 400 ? `${produtos.slice(0, 400)}...` : produtos);
        semVenda.sort((a, b) => a.due_date.localeCompare(b.due_date)).forEach((p, n) => linhas.push(linhaDaParcela(p, n)));
    }

    linhas.push("", `*Total em aberto: ${formatBRL(total)}*`);
    if (vencido > 0) linhas.push(`Sendo ${formatBRL(vencido)} já vencido.`);
    linhas.push("", "Qualquer dúvida me chama! 💖");
    return linhas.join("\n");
}
