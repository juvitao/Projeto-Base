/**
 * Traduz erro do banco, da rede ou do login para frase que a revendedora entende.
 * A decisão é pelo código do erro. O texto só é aproveitado quando vem das nossas
 * funções do banco (RAISE EXCEPTION), que já escrevem em português para a usuária.
 */

interface ErroConhecido {
    code?: string;
    message?: string;
    status?: number;
}

const MENSAGEM_PADRAO = "Não deu certo agora. Tente de novo em instantes.";

const POR_CODIGO: Record<string, string> = {
    // Postgres
    "23505": "Esse registro já existe.",
    "23503": "Não dá para concluir: existem outros registros ligados a este.",
    "23502": "Faltou preencher um campo obrigatório.",
    "23514": "Algum valor informado não é aceito. Confira os campos e tente de novo.",
    "22P02": "Algum valor informado está em formato inválido. Confira os campos.",
    "22003": "Algum número informado é grande demais.",
    "22007": "Data inválida. Confira o dia informado.",
    "22008": "Data inválida. Confira o dia informado.",
    "57014": "A consulta demorou demais. Tente de novo.",
    // PostgREST
    PGRST116: "Registro não encontrado.",
    PGRST301: "Sua sessão expirou. Entre de novo.",
    PGRST303: "Sua sessão expirou. Entre de novo.",
    // Login e cadastro (Supabase Auth)
    invalid_credentials: "E-mail ou senha incorretos.",
    email_not_confirmed: "Confirme seu e-mail antes de entrar. Veja também a caixa de spam.",
    user_already_exists: "Já existe uma conta com esse e-mail.",
    email_exists: "Já existe uma conta com esse e-mail.",
    weak_password: "Senha fraca. Use pelo menos 6 caracteres.",
    over_email_send_rate_limit: "Muitas tentativas seguidas. Espere um minuto e tente de novo.",
    over_request_rate_limit: "Muitas tentativas seguidas. Espere um minuto e tente de novo.",
    session_expired: "Sua sessão expirou. Entre de novo.",
};

/** Códigos em que o texto vem de um RAISE EXCEPTION nosso, escrito para a usuária. */
const CODIGOS_COM_TEXTO_DO_BANCO = new Set(["P0001", "42501"]);

function ehErroDeRede(erro: ErroConhecido): boolean {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
    const texto = erro.message ?? "";
    return /failed to fetch|networkerror|load failed|err_internet|network request failed/i.test(texto);
}

/** Texto escrito pelas nossas funções tem acento ou termina a frase em português; o do Postgres é inglês. */
function pareceTextoNosso(texto: string): boolean {
    return /[áàâãéêíóôõúç]/i.test(texto) || /^(estoque|cliente|item|venda|parcela|forma|quantidade|total|desconto|sem |a venda)/i.test(texto);
}

export function traduzErro(erro: unknown): string {
    if (!erro || typeof erro !== "object") return MENSAGEM_PADRAO;
    const conhecido = erro as ErroConhecido;

    if (ehErroDeRede(conhecido)) {
        return "Sem conexão com a internet. Confira a rede e tente de novo.";
    }

    const codigo = conhecido.code ?? "";
    const texto = (conhecido.message ?? "").trim();

    if (CODIGOS_COM_TEXTO_DO_BANCO.has(codigo) && texto && pareceTextoNosso(texto)) {
        // "Estoque insuficiente para o item: Batom (disponível: 2)" vira frase direta
        const semEstoque = texto.match(/^Estoque insuficiente para o item: (.+) \(dispon[ií]vel: (-?\d+)\)$/);
        if (semEstoque) {
            const [, nome, restam] = semEstoque;
            const quantidade = Number(restam);
            if (quantidade <= 0) return `Não tem mais ${nome} no estoque.`;
            return `Não tem estoque suficiente de ${nome}: só ${quantidade === 1 ? "resta 1" : `restam ${quantidade}`}.`;
        }
        return texto;
    }

    if (codigo === "42501") return "Você não tem permissão para fazer isso.";
    if (POR_CODIGO[codigo]) return POR_CODIGO[codigo];
    if (conhecido.status === 401) return "Sua sessão expirou. Entre de novo.";

    // Erro que ainda não conhecemos: fica no console para diagnóstico, a tela mostra frase neutra.
    console.error("Erro não traduzido:", erro);
    return MENSAGEM_PADRAO;
}
