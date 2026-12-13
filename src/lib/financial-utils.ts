// ============================================
// Utilitários Financeiros
// ============================================

/**
 * Formata um valor numérico para Real brasileiro (BRL)
 */
export function formatBRL(value: number): string {
    return new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
    }).format(value);
}

/**
 * Calcula o valor líquido após dedução da taxa da maquininha
 */
export function calculateNetAmount(amount: number, feePercent: number): number {
    return amount - (amount * feePercent) / 100;
}

// Taxas padrão de maquininha (em %)
export const DEFAULT_CARD_FEES: Record<string, number> = {
    dinheiro: 0,
    pix: 0,
    debito: 1.99,
    credito_vista: 4.99,
    credito_2x: 6.99,
    credito_3x: 7.99,
    credito_6x: 9.99,
    credito_12x: 12.99,
};

// Labels de formas de pagamento
export const PAYMENT_METHODS = [
    { value: "dinheiro", label: "Dinheiro" },
    { value: "pix", label: "Pix" },
    { value: "debito", label: "Débito" },
    { value: "credito_vista", label: "Crédito à Vista" },
    { value: "credito_2x", label: "Crédito 2x" },
    { value: "credito_3x", label: "Crédito 3x" },
    { value: "credito_6x", label: "Crédito 6x" },
    { value: "credito_12x", label: "Crédito 12x" },
] as const;

// Categorias de receita
export const INCOME_CATEGORIES = [
    { value: "venda_produto", label: "Venda de Produto" },
    { value: "servico", label: "Serviço" },
    { value: "comissao", label: "Comissão" },
    { value: "outros_receita", label: "Outros" },
] as const;

// Categorias que só o banco grava (venda, fiado, estorno). Não entram no formulário de lançamento manual.
const CATEGORIAS_DO_SISTEMA = [
    { value: "entrada_fiado", label: "Entrada de fiado" },
    { value: "recebimento_fiado", label: "Recebimento de fiado" },
    { value: "estorno_venda", label: "Devolução" },
] as const;

// Categorias de despesa
export const EXPENSE_CATEGORIES = [
    { value: "compra_produtos", label: "Compra de Produtos" },
    { value: "frete", label: "Frete / Entrega" },
    { value: "embalagens", label: "Embalagens" },
    { value: "transporte", label: "Transporte" },
    { value: "internet_celular", label: "Internet / Celular" },
    { value: "marketing", label: "Marketing / Divulgação" },
    { value: "outros_despesa", label: "Outros" },
] as const;

/**
 * Retorna o label de uma categoria a partir do value
 */
export function getCategoryLabel(value: string): string {
    const all = [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES, ...CATEGORIAS_DO_SISTEMA];
    return all.find((c) => c.value === value)?.label ?? value;
}

/**
 * Retorna o label de um método de pagamento
 */
export function getPaymentLabel(value: string): string {
    if (value === "credito") return "Crédito";
    if (value === "fiado") return "Fiado";
    return PAYMENT_METHODS.find((p) => p.value === value)?.label ?? value;
}

/**
 * Lê um valor em dinheiro digitado do jeito brasileiro e devolve número.
 * Aceita "12,50", "1.234,56", "R$ 12,5" e também "12.50" (ponto como decimal).
 * Devolve null quando o campo está vazio ou o texto não é um valor.
 */
export function parseMoneyBR(text: string): number | null {
    const limpo = text.replace(/[^\d.,-]/g, "");
    if (!limpo || !/\d/.test(limpo)) return null;

    let normalizado: string;
    if (limpo.includes(",")) {
        // Vírgula é o decimal; ponto, se houver, separa milhar
        normalizado = limpo.replace(/\./g, "").replace(",", ".");
    } else if (/^-?\d{1,3}(\.\d{3})+$/.test(limpo)) {
        // "1.500" sem vírgula é mil e quinhentos, não um e meio
        normalizado = limpo.replace(/\./g, "");
    } else {
        normalizado = limpo;
    }

    const valor = Number(normalizado);
    return Number.isFinite(valor) ? Math.round(valor * 100) / 100 : null;
}

/** Mostra um número no campo de dinheiro: 12.5 vira "12,50". */
export function formatMoneyInput(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) return "";
    return value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
}

/**
 * Texto curto do lançamento para a lista: o banco grava "Recebimento de fiado - Fulana (venda #31)",
 * e o título da linha já diz a categoria. Tira o prefixo repetido e o parêntese: "Fulana · venda #31".
 */
export function descricaoCurta(descricao: string | null | undefined, categoria: string): string | null {
    if (!descricao) return null;
    let texto = descricao.trim();
    const rotulo = getCategoryLabel(categoria);
    if (texto.toLowerCase().startsWith(rotulo.toLowerCase())) texto = texto.slice(rotulo.length).replace(/^\s*[-–:]\s*/, "");
    texto = texto.replace(/\s*\((venda #\d+)\)/i, " · $1").trim();
    return texto || null;
}
