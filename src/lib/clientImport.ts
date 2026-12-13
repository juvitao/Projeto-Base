import Papa from "papaparse";
import { clientSchema, normalizarTelefone, type ClientFormData } from "@/lib/schemas/client";
import { primeiraMensagem } from "@/lib/schemas/common";

/** Uma linha da planilha depois de lida e conferida, como aparece na prévia. */
export interface LinhaImportada {
    numero: number;
    dados: ClientFormData;
    /** nova: deve entrar. repetida: o banco deve ignorar. recusada: nem é enviada. */
    situacao: "nova" | "repetida" | "recusada";
    motivo: string | null;
}

/** O que a prévia precisa saber de quem já está cadastrada. */
export interface ClienteExistente {
    name: string;
    phone_normalized: string | null;
}

type Coluna = keyof ClientFormData;

const ORDEM_SEM_CABECALHO: Coluna[] = ["name", "phone", "email", "address", "birth_date", "notes"];

const NOMES_DE_COLUNA: Record<string, Coluna> = {
    nome: "name", name: "name", cliente: "name", "nome completo": "name",
    telefone: "phone", celular: "phone", whatsapp: "phone", fone: "phone", phone: "phone", contato: "phone",
    email: "email", "e-mail": "email",
    endereco: "address", address: "address",
    aniversario: "birth_date", nascimento: "birth_date", "data de nascimento": "birth_date", birth_date: "birth_date",
    anotacao: "notes", anotacoes: "notes", observacao: "notes", observacoes: "notes", notas: "notes", notes: "notes",
};

const chave = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

/** Aceita 25/12/1990, 25-12-1990 e 1990-12-25. Outro formato segue como veio e é recusado pelo schema. */
function dataParaISO(texto: string): string {
    const br = texto.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (!br) return texto.trim();
    return `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
}

/**
 * Lê texto colado ou conteúdo de arquivo CSV (vírgula, ponto e vírgula ou tabulação),
 * reconhece cabeçalho e marca cada linha. A decisão final de repetida é do banco:
 * aqui é só a prévia, com a mesma limpeza de telefone que ele usa.
 */
export function lerClientes(texto: string, existentes: ClienteExistente[]): LinhaImportada[] {
    const { data } = Papa.parse<string[]>(texto.replace(/^\uFEFF/, ""), {
        skipEmptyLines: "greedy",
        delimitersToGuess: ["\t", ";", ","],
    });
    if (data.length === 0) return [];

    const primeira = data[0].map((celula) => NOMES_DE_COLUNA[chave(celula ?? "")]);
    const temCabecalho = primeira.includes("name");
    const colunas: (Coluna | undefined)[] = temCabecalho ? primeira : ORDEM_SEM_CABECALHO;
    const linhas = temCabecalho ? data.slice(1) : data;

    const telefonesExistentes = new Map<string, string>();
    const nomesSemTelefone = new Set<string>();
    for (const c of existentes) {
        if (c.phone_normalized) telefonesExistentes.set(c.phone_normalized, c.name);
        else nomesSemTelefone.add(c.name.trim().toLowerCase());
    }
    const telefonesDoArquivo = new Set<string>();
    const nomesDoArquivo = new Set<string>();

    return linhas.map((celulas, indice): LinhaImportada => {
        const bruto: ClientFormData = { name: "", phone: "", email: "", address: "", birth_date: "", notes: "" };
        colunas.forEach((coluna, posicao) => {
            if (coluna && !bruto[coluna]) bruto[coluna] = (celulas[posicao] ?? "").trim();
        });
        bruto.birth_date = dataParaISO(bruto.birth_date);

        const numero = indice + (temCabecalho ? 2 : 1);
        // Linha com separador diferente do resto da lista: o telefone fica grudado no nome
        if (/[\t;]/.test(bruto.name) || bruto.name.replace(/\D/g, "").length >= 8) {
            return { numero, dados: bruto, situacao: "recusada", motivo: "Não deu para separar as colunas desta linha." };
        }
        const validado = clientSchema.safeParse(bruto);
        if (!validado.success) {
            return { numero, dados: bruto, situacao: "recusada", motivo: primeiraMensagem(validado.error) };
        }

        const dados = validado.data;
        const telefone = normalizarTelefone(dados.phone);
        let motivo: string | null = null;
        if (telefone) {
            const dona = telefonesExistentes.get(telefone);
            if (dona) motivo = `Telefone já cadastrado: ${dona}`;
            else if (telefonesDoArquivo.has(telefone)) motivo = "Telefone repetido nesta lista";
            telefonesDoArquivo.add(telefone);
        } else {
            // Sem telefone, o banco compara pelo nome, ignorando só maiúsculas
            const nome = dados.name.toLowerCase();
            if (nomesSemTelefone.has(nome)) motivo = "Já existe cliente sem telefone com esse nome";
            else if (nomesDoArquivo.has(nome)) motivo = "Nome repetido nesta lista, sem telefone";
            nomesDoArquivo.add(nome);
        }
        return { numero, dados, situacao: motivo ? "repetida" : "nova", motivo };
    });
}

/** Planilha salva pelo Excel em português costuma vir em Windows-1252, não em UTF-8. */
export async function lerArquivoDeTexto(arquivo: File): Promise<string> {
    const bytes = await arquivo.arrayBuffer();
    const utf8 = new TextDecoder("utf-8").decode(bytes);
    return utf8.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(bytes) : utf8;
}
