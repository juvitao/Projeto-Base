import { useMemo, useRef, useState } from "react";
import { AlertCircle, Check, CheckCircle2, FileUp, Loader2, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormSheet } from "@/components/shared/FormSheet";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import { lerArquivoDeTexto, lerClientes, type LinhaImportada } from "@/lib/clientImport";
import { useClients, useImportClients } from "@/hooks/useClients";

interface Props {
    open: boolean;
    onClose: () => void;
}

const TAMANHO_MAXIMO = 2 * 1024 * 1024;
const LINHAS_NA_PREVIA = 200;

const ICONE: Record<LinhaImportada["situacao"], { Icone: typeof Check; classe: string; rotulo: string }> = {
    nova: { Icone: Check, classe: "text-primary", rotulo: "Nova" },
    repetida: { Icone: Minus, classe: "text-muted-foreground", rotulo: "Repetida" },
    recusada: { Icone: AlertCircle, classe: "text-destructive-text", rotulo: "Recusada" },
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Folha de importação: arquivo CSV ou lista colada, com a conferência linha a linha antes de gravar. */
export function BulkClientImportSheet({ open, onClose }: Props) {
    const { toast } = useToast();
    const { clients } = useClients();
    const { importClients, isImporting } = useImportClients();
    const [rawText, setRawText] = useState("");
    const [fileName, setFileName] = useState<string | null>(null);
    const [result, setResult] = useState<{ importados: number; ignorados: number; recusadas: number } | null>(null);
    const fileInput = useRef<HTMLInputElement>(null);

    const linhas = useMemo(() => lerClientes(rawText, clients), [rawText, clients]);
    const novas = linhas.filter((l) => l.situacao === "nova").length;
    const repetidas = linhas.filter((l) => l.situacao === "repetida").length;
    const recusadas = linhas.filter((l) => l.situacao === "recusada").length;
    const enviaveis = novas + repetidas;

    const handleFile = async (evento: React.ChangeEvent<HTMLInputElement>) => {
        const arquivo = evento.target.files?.[0];
        evento.target.value = "";
        if (!arquivo) return;
        if (arquivo.size > TAMANHO_MAXIMO) {
            toast({ title: "Arquivo grande demais", description: "O limite é 2 MB. Divida a planilha e importe em partes.", variant: "destructive" });
            return;
        }
        try {
            setRawText(await lerArquivoDeTexto(arquivo));
            setFileName(arquivo.name);
        } catch {
            toast({ title: "Não deu para ler o arquivo", description: "Salve a planilha como CSV e tente de novo.", variant: "destructive" });
        }
    };

    const handleImport = async () => {
        // As repetidas também vão: quem decide o que já existe é o banco, e o resultado mostrado é o dele
        const validas = linhas.filter((l) => l.situacao !== "recusada").map((l) => l.dados);
        if (validas.length === 0) return;
        try {
            const resposta = await importClients(validas);
            setResult({ ...resposta, recusadas });
        } catch (err) {
            toast({ title: "A importação não foi concluída", description: traduzErro(err), variant: "destructive" });
        }
    };

    const handleClose = () => {
        setRawText("");
        setFileName(null);
        setResult(null);
        onClose();
    };

    return (
        <FormSheet
            open={open}
            onClose={handleClose}
            busy={isImporting}
            title="Importar clientes"
            description={result ? undefined : "Uma cliente por linha. Só o nome é obrigatório."}
            data-testid="importar-clientes"
            footer={result ? (
                <Button type="button" onClick={handleClose}>Fechar</Button>
            ) : (
                <Button type="button" onClick={handleImport} disabled={isImporting || enviaveis === 0}>
                    {isImporting && <Loader2 className="animate-spin" />}
                    {isImporting ? "Importando..." : `Importar ${plural(novas, "cliente", "clientes")}`}
                </Button>
            )}
        >
            {result ? (
                <div role="status" className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-soft-foreground">
                        <CheckCircle2 className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 space-y-1">
                        <p className="text-base font-semibold">
                            {plural(result.importados, "cliente nova", "clientes novas")}, {plural(result.ignorados, "ignorada", "ignoradas")}
                        </p>
                        {result.ignorados > 0 && (
                            <p className="text-sm text-muted-foreground">As ignoradas já estavam cadastradas ou vieram repetidas na lista.</p>
                        )}
                        {result.recusadas > 0 && (
                            <p className="text-sm text-muted-foreground">
                                {plural(result.recusadas, "linha recusada não foi enviada", "linhas recusadas não foram enviadas")}.
                            </p>
                        )}
                    </div>
                </div>
            ) : (
                <>
                    <div className="space-y-2">
                        <input ref={fileInput} type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={handleFile} aria-label="Arquivo CSV de clientes" />
                        <Button type="button" variant="outline" className="w-full" onClick={() => fileInput.current?.click()} disabled={isImporting}>
                            <FileUp /> Escolher arquivo CSV
                        </Button>
                        {fileName && <p className="break-words text-sm text-muted-foreground">Arquivo: {fileName}</p>}
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="lista-de-clientes" className="text-sm font-medium">Ou cole a lista aqui</label>
                        <Textarea
                            id="lista-de-clientes"
                            placeholder={"Maria Silva; (31) 98888-7777\nJoana Santos; (31) 97777-6666\nAna Oliveira"}
                            value={rawText}
                            onChange={(e) => { setRawText(e.target.value); setFileName(null); }}
                            rows={5}
                        />
                        <p className="text-caption text-muted-foreground">
                            Colunas, nesta ordem ou com cabeçalho: nome, telefone, e-mail, endereço, aniversário.
                        </p>
                    </div>

                    {linhas.length > 0 && (
                        <section data-testid="previa-da-importacao" className="overflow-hidden rounded-2xl border border-border bg-card">
                            <p className="border-b border-border bg-muted px-4 py-2 text-sm">
                                <span className="font-medium">{plural(novas, "nova", "novas")}</span>
                                {repetidas > 0 && `, ${plural(repetidas, "repetida", "repetidas")}`}
                                {recusadas > 0 && `, ${plural(recusadas, "recusada", "recusadas")}`}
                            </p>
                            <ul className="divide-y divide-border">
                                {linhas.slice(0, LINHAS_NA_PREVIA).map((l) => {
                                    const { Icone, classe, rotulo } = ICONE[l.situacao];
                                    return (
                                        <li key={l.numero} className="flex items-start gap-3 px-4 py-2">
                                            <div className="min-w-0 flex-1">
                                                <p className="break-words text-sm font-medium">{l.dados.name || "Sem nome"}</p>
                                                <p className="break-words text-caption text-muted-foreground">
                                                    {l.dados.phone || "Sem telefone"}{l.motivo ? `. ${l.motivo}` : ""}
                                                </p>
                                            </div>
                                            <span className={`inline-flex shrink-0 items-center gap-1 text-caption font-medium ${classe}`}>
                                                <Icone className="size-3.5" aria-hidden />{rotulo}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                            {linhas.length > LINHAS_NA_PREVIA && (
                                <p className="border-t border-border px-4 py-2 text-center text-caption text-muted-foreground">
                                    e mais {linhas.length - LINHAS_NA_PREVIA} linhas
                                </p>
                            )}
                        </section>
                    )}
                </>
            )}
        </FormSheet>
    );
}
