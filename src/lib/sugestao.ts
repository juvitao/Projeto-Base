/**
 * Sugestão de escrita: compara o que ela digitou com palavras conhecidas e propõe a correção.
 * Nunca troca sozinho: a tela mostra "Você quis dizer...?" e ela decide.
 * Roda só no navegador, sem mandar texto para fora.
 */

/** Palavras do ramo: tipos de produto, linhas e marcas que mais aparecem nas vendas de revenda. */
const DICIONARIO_BASE = [
    // tipos de produto
    "hidratante", "perfume", "colônia", "deo-colônia", "desodorante", "sabonete", "líquido", "shampoo", "condicionador",
    "máscara", "creme", "loção", "óleo", "batom", "base", "pó", "corretivo", "rímel", "máscara de cílios", "delineador",
    "esmalte", "gloss", "blush", "iluminador", "primer", "esponja", "pincel", "kit", "refil", "estojo", "body splash",
    "splash", "spray", "gel", "esfoliante", "protetor", "solar", "sérum", "tônico", "demaquilante", "água micelar",
    "leave-in", "finalizador", "pomada", "bruma", "talco", "antitranspirante", "roll-on", "presente", "necessaire",
    "corporal", "facial", "mãos", "pés", "cabelo", "barba", "infantil", "masculino", "feminino", "intenso", "intensa",
    "noturno", "noite", "dia", "lábios", "olhos", "rosto", "corpo", "unhas", "nutritivo", "nutritiva", "reparador",
    "hidratação", "perfumado", "perfumada", "desodorante colônia", "eau de parfum", "eau de toilette", "parfum",
    // linhas e marcas comuns em revenda
    "boticário", "natura", "avon", "eudora", "jequiti", "mary kay", "o.u.i", "quem disse berenice",
    "floratta", "malbec", "lily", "egeo", "kaiak", "ekos", "tododia", "cuide-se bem", "nativa spa", "quasar", "glamour",
    "liz", "club 6", "coffee", "essencial", "humor", "luna", "una", "chronos", "far away", "make b", "intense",
    "arbo", "zaad", "uomo", "accordes", "biografia", "homem", "kriska", "faces", "mamãe e bebê", "plant", "lumina",
    "siàge", "instance", "imensi", "lovely", "elysée", "match", "botik", "dr. botica", "botica", "lattafa",
    "ameixa", "ameixa negra", "morango", "pitanga", "maracujá", "castanha", "baunilha", "algodão", "rosa", "lavanda",
    "camomila", "erva doce", "erva-doce", "flor de laranjeira", "coco", "chocolate", "pêssego", "framboesa",
    "red", "blue", "rose", "gold", "black", "white", "passion", "flores secretas",
    "nature", "diamond", "nutri", "vip", "boa", "íntimo", "íntima", "sweet", "pink", "fresh", "sport", "secret", "love", "kids", "baby", "men", "woman", "classic", "deluxe", "premium",
];

/** Minúsculo, sem acento e sem espaço repetido: "Colônia " e "colonia" contam como iguais. */
export function normalizar(texto: string): string {
    return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Quantas letras precisa trocar, tirar ou pôr para um texto virar o outro. */
function distancia(a: string, b: string): number {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const atual = [i];
        for (let j = 1; j <= b.length; j++) {
            atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        anterior = atual;
    }
    return anterior[b.length];
}

/** Tolerância por tamanho: palavra curta aceita 1 erro, palavra longa aceita 2. */
const tolerancia = (tamanho: number) => (tamanho <= 4 ? 0 : tamanho <= 7 ? 1 : 2);

/** Segue o jeito que ela escreveu: tudo maiúsculo, só a primeira maiúscula, ou minúsculo. */
function noMesmoFormato(original: string, sugestao: string): string {
    if (original === original.toUpperCase() && original !== original.toLowerCase()) return sugestao.toUpperCase();
    if (original[0] && original[0] === original[0].toUpperCase()) return sugestao.charAt(0).toUpperCase() + sugestao.slice(1);
    return sugestao.toLowerCase();
}

/** Palavras soltas (e expressões de até 3 palavras) do dicionário base mais os nomes que ela já usa. */
export function montarDicionario(nomesConhecidos: string[]): Map<string, string> {
    const mapa = new Map<string, string>();
    const por = (termo: string) => {
        const chave = normalizar(termo);
        if (chave.length >= 3 && !mapa.has(chave)) mapa.set(chave, termo.toLowerCase());
    };
    DICIONARIO_BASE.forEach(por);
    for (const nome of nomesConhecidos) nome.split(/\s+/).forEach(por);
    return mapa;
}

/**
 * Propõe o texto corrigido, ou null se não há o que sugerir. Junta palavras grudadas por engano
 * ("cuidese" → "cuide-se") comparando também pares e trios de palavras com as expressões do dicionário.
 */
export function sugerirCorrecao(texto: string, dicionario: Map<string, string>): string | null {
    const palavras = texto.trim().split(/\s+/).filter(Boolean);
    if (palavras.length === 0) return null;
    const chaves = [...dicionario.keys()];
    const saida: string[] = [];
    let mudou = false;

    for (let i = 0; i < palavras.length; ) {
        let achou = false;
        // Tenta 3, 2 e 1 palavras juntas, para pegar "cuide se bem" ou "cuidese bem"
        for (const n of [3, 2, 1]) {
            if (i + n > palavras.length) continue;
            const trecho = palavras.slice(i, i + n).join(" ");
            const alvo = normalizar(trecho);
            if (/\d/.test(alvo)) continue;
            if (dicionario.has(alvo)) {
                if (n > 1 || alvo.length >= 3) {
                    saida.push(trecho);
                    i += n;
                    achou = true;
                    break;
                }
            }
            const limite = tolerancia(alvo.replace(/[^a-z]/g, "").length);
            if (limite === 0) continue;
            let melhor: string | null = null;
            let menor = limite + 1;
            for (const chave of chaves) {
                if (Math.abs(chave.length - alvo.length) > limite || chave[0] !== alvo[0]) continue;
                // Expressão do dicionário só casa com o mesmo número de palavras ou com palavras grudadas
                const d = distancia(alvo, chave);
                if (d < menor) { menor = d; melhor = chave; }
            }
            if (melhor && menor > 0) {
                saida.push(noMesmoFormato(trecho, dicionario.get(melhor)!));
                mudou = true;
                i += n;
                achou = true;
                break;
            }
        }
        if (!achou) {
            saida.push(palavras[i]);
            i += 1;
        }
    }
    const resultado = saida.join(" ");
    return mudou && normalizar(resultado) !== normalizar(texto) ? resultado : null;
}

/** Nome já cadastrado que parece o digitado (para não criar a mesma cliente ou produto duas vezes). */
export function nomeParecido(texto: string, nomes: string[]): string | null {
    const alvo = normalizar(texto);
    if (alvo.length < 4) return null;
    let melhor: string | null = null;
    let menor = Infinity;
    for (const nome of nomes) {
        const chave = normalizar(nome);
        if (chave === alvo) return null;
        const d = distancia(alvo, chave);
        if (d < menor) { menor = d; melhor = nome; }
    }
    return melhor && menor <= Math.max(1, Math.floor(alvo.length * 0.2)) ? melhor : null;
}
