import { useMemo, useRef, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AlertCircle, Check, CheckCircle2, FileUp, Loader2, Minus, Upload } from "lucide-react";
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

export function BulkClientImportDialog({ open, onClose }: Props) {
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
        if (isImporting) return;
        setRawText("");
        setFileName(null);
        setResult(null);
        onClose();
    };

    return (
        <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
            <DialogContent className="sm:max-w-2xl max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Importar clientes</DialogTitle>
                    <DialogDescription>
                        Envie um arquivo CSV ou cole da planilha, uma cliente por linha. Colunas, nesta ordem ou com
                        cabeçalho: nome, telefone, e-mail, endereço, aniversário. Só o nome é obrigatório.
                    </DialogDescription>
                </DialogHeader>

                {result ? (
                    <div className="py-6 text-center space-y-2">
                        <CheckCircle2 className="w-12 h-12 text-primary mx-auto" />
                        <p className="text-lg font-semibold">
                            {plural(result.importados, "nova", "novas")}, {plural(result.ignorados, "ignorada", "ignoradas")}
                        </p>
                        {result.ignorados > 0 && (
                            <p className="text-sm text-muted-foreground">As ignoradas já estavam cadastradas ou vieram repetidas na lista.</p>
                        )}
                        {result.recusadas > 0 && (
                            <p className="text-sm text-muted-foreground">
                                {plural(result.recusadas, "linha recusada não foi enviada", "linhas recusadas não foram enviadas")}.
                            </p>
                        )}
                        <Button onClick={handleClose} className="mt-4 active:scale-95 transition-transform">Fechar</Button>
                    </div>
                ) : (
                    <>
                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center gap-3">
                                <input ref={fileInput} type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={handleFile} aria-label="Arquivo CSV de clientes" />
                                <Button type="button" variant="outline" className="gap-2 active:scale-95 transition-transform" onClick={() => fileInput.current?.click()} disabled={isImporting}>
                                    <FileUp className="w-4 h-4" /> Escolher arquivo CSV
                                </Button>
                                {fileName && <span className="text-sm text-muted-foreground truncate">{fileName}</span>}
                            </div>

                            <Textarea
                                aria-label="Lista de clientes"
                                placeholder={"Maria Silva; (31) 98888-7777\nJoana Santos; (31) 97777-6666; joana@exemplo.com\nAna Oliveira"}
                                value={rawText}
                                onChange={(e) => { setRawText(e.target.value); setFileName(null); }}
                                rows={6}
                                className="font-mono"
                            />

                            {linhas.length > 0 && (
                                <div className="border rounded-2xl overflow-hidden border-border bg-card">
                                    <p className="bg-muted/50 px-3 py-2 border-b text-sm">
                                        <span className="font-medium">{plural(novas, "nova", "novas")}</span>
                                        {repetidas > 0 && `, ${plural(repetidas, "repetida", "repetidas")}`}
                                        {recusadas > 0 && `, ${plural(recusadas, "recusada", "recusadas")}`}
                                    </p>
                                    <div className="max-h-[240px] overflow-auto">
                                        <table className="w-full text-caption">
                                            <thead className="sr-only">
                                                <tr><th>Situação</th><th>Nome</th><th>Telefone</th><th>Motivo</th></tr>
                                            </thead>
                                            <tbody>
                                                {linhas.slice(0, LINHAS_NA_PREVIA).map((l) => {
                                                    const { Icone, classe, rotulo } = ICONE[l.situacao];
                                                    return (
                                                        <tr key={l.numero} className="border-b last:border-0 align-top">
                                                            <td className={`px-3 py-1.5 whitespace-nowrap ${classe}`}>
                                                                <span className="inline-flex items-center gap-1"><Icone className="w-3.5 h-3.5" />{rotulo}</span>
                                                            </td>
                                                            <td className="px-2 py-1.5 font-medium">{l.dados.name || "Sem nome"}</td>
                                                            <td className="px-2 py-1.5 text-muted-foreground whitespace-nowrap">{l.dados.phone || "sem telefone"}</td>
                                                            <td className="px-3 py-1.5 text-muted-foreground">{l.motivo ?? ""}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                        {linhas.length > LINHAS_NA_PREVIA && (
                                            <p className="text-caption text-muted-foreground text-center py-1.5">
                                                e mais {linhas.length - LINHAS_NA_PREVIA} linhas
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        <DialogFooter className="gap-2 sm:gap-0">
                            <Button variant="outline" onClick={handleClose} disabled={isImporting} className="active:scale-95 transition-transform">
                                Cancelar
                            </Button>
                            <Button onClick={handleImport} disabled={isImporting || enviaveis === 0} className="gap-1.5 active:scale-95 transition-transform">
                                {isImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                                {isImporting ? "Importando..." : `Importar ${plural(novas, "cliente", "clientes")}`}
                            </Button>
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
