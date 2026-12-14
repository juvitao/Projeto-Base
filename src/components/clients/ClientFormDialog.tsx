import { useEffect, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import { CLIENTE_VAZIA, clientSchema, type ClientFormData } from "@/lib/schemas/client";
import { TelefoneRepetidoError, useClients, useSaveClient, type Client } from "@/hooks/useClients";
import { nomeParecido } from "@/lib/sugestao";

interface Props {
    open: boolean;
    onClose: () => void;
    /** Cliente em edição. Sem ela, o formulário cadastra uma nova. */
    client?: Client | null;
    /** Nome já digitado na busca, para não pedir de novo. */
    initialName?: string;
    onSaved?: (client: Client) => void;
    /** Quando o telefone já é de outra cliente: o que fazer com ela e o texto do botão. */
    onUseExisting: (client: Client) => void;
    useExistingLabel: string;
    /** Oferece a ação também quando a dona do telefone está arquivada (a ficha deixa reativar; a venda não). */
    offerArchived?: boolean;
}

type Erros = Partial<Record<keyof ClientFormData, string>>;

const paraOFormulario = (client: Client): ClientFormData => ({
    name: client.name,
    phone: client.phone ?? "",
    email: client.email ?? "",
    address: client.address ?? "",
    birth_date: client.birth_date ?? "",
    notes: client.notes ?? "",
});

/** Formulário único de cliente: cadastra e edita, na tela de clientes e durante a venda. */
export function ClientFormDialog({ open, onClose, client, initialName, onSaved, onUseExisting, useExistingLabel, offerArchived = false }: Props) {
    const { toast } = useToast();
    const { saveClient, isSaving } = useSaveClient();
    const [dados, setDados] = useState<ClientFormData>(CLIENTE_VAZIA);
    const [erros, setErros] = useState<Erros>({});
    const [repetida, setRepetida] = useState<TelefoneRepetidoError | null>(null);
    const [maisOpcoes, setMaisOpcoes] = useState(false);
    const { clients: todas } = useClients();
    const [parecidaIgnorada, setParecidaIgnorada] = useState<string | null>(null);

    // Cada abertura começa limpa (ou com os dados da cliente em edição)
    useEffect(() => {
        if (!open) return;
        const inicial = client ? paraOFormulario(client) : { ...CLIENTE_VAZIA, name: initialName?.trim() ?? "" };
        setDados(inicial);
        setErros({});
        setRepetida(null);
        setMaisOpcoes(!!(inicial.email || inicial.address || inicial.birth_date || inicial.notes));
    }, [open, client, initialName]);

    const mudar = (campo: keyof ClientFormData, valor: string) => {
        setDados((atual) => ({ ...atual, [campo]: valor }));
        setErros((atual) => ({ ...atual, [campo]: undefined }));
        if (campo === "phone") setRepetida(null);
    };

    const salvar = async (evento: React.FormEvent) => {
        evento.preventDefault();
        const validado = clientSchema.safeParse(dados);
        if (!validado.success) {
            const novos: Erros = {};
            for (const problema of validado.error.issues) {
                const campo = problema.path[0] as keyof ClientFormData;
                novos[campo] ??= problema.message;
            }
            setErros(novos);
            if (novos.email || novos.address || novos.birth_date || novos.notes) setMaisOpcoes(true);
            return;
        }
        try {
            const salva = await saveClient({ id: client?.id, dados: validado.data });
            toast({ title: client ? "Dados salvos" : "Cliente cadastrada" });
            onSaved?.(salva);
            onClose();
        } catch (erro) {
            if (erro instanceof TelefoneRepetidoError) {
                setRepetida(erro);
                return;
            }
            toast({
                title: client ? "Os dados não foram salvos" : "A cliente não foi cadastrada",
                description: traduzErro(erro),
                variant: "destructive",
            });
        }
    };

    const campo = (
        chave: keyof ClientFormData,
        rotulo: string,
        props: React.ComponentProps<typeof Input> = {},
    ) => (
        <div className="space-y-1.5">
            <Label htmlFor={`cliente-${chave}`} className="text-sm font-medium">{rotulo}</Label>
            <Input
                id={`cliente-${chave}`}
                value={dados[chave]}
                onChange={(e) => mudar(chave, e.target.value)}
                aria-invalid={!!erros[chave]}
                {...props}
            />
            {erros[chave] && <p role="alert" className="text-caption text-destructive-text">{erros[chave]}</p>}
        </div>
    );

    return (
        <FormSheet
            open={open}
            onClose={onClose}
            onSubmit={salvar}
            busy={isSaving}
            title={client ? "Editar dados" : "Novo cliente"}
            footer={
                <Button type="submit" disabled={isSaving}>
                    {isSaving && <Loader2 className="animate-spin" />}
                    {isSaving ? "Salvando..." : "Salvar cliente"}
                </Button>
            }
        >
                    {campo("name", "Nome", { placeholder: "Nome da cliente", autoComplete: "off", autoFocus: true, autoCapitalize: "words" })}
                    {(() => {
                        if (client) return null;
                        const nome = nomeParecido(dados.name, todas.map((c) => c.name));
                        const existente = nome ? todas.find((c) => c.name === nome) : undefined;
                        if (!existente || parecidaIgnorada === dados.name) return null;
                        return (
                            <div role="status" className="space-y-2 rounded-lg border border-primary/30 bg-primary-soft p-3 text-sm">
                                <p>Já existe <strong className="font-semibold">{existente.name}</strong>. É a mesma pessoa?</p>
                                <div className="flex flex-wrap gap-2">
                                    {(offerArchived || !existente.archived_at) && (
                                        <Button type="button" size="sm" onClick={() => { onUseExisting(existente); onClose(); }}>Sim, usar ela</Button>
                                    )}
                                    <Button type="button" size="sm" variant="outline" onClick={() => setParecidaIgnorada(dados.name)}>Não, é outra</Button>
                                </div>
                            </div>
                        );
                    })()}
                    {campo("phone", "Telefone (WhatsApp)", { type: "tel", inputMode: "tel", placeholder: "(31) 98888-7777", autoComplete: "off" })}

                    {repetida && (
                        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive-soft p-3 space-y-2">
                            <p className="text-sm text-destructive-text">{repetida.message}</p>
                            {(offerArchived || !repetida.existente.archived_at) ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="active:scale-95 transition-transform"
                                    onClick={() => { onUseExisting(repetida.existente); onClose(); }}
                                >
                                    {useExistingLabel}
                                </Button>
                            ) : (
                                <p className="text-sm text-muted-foreground">Reative o cadastro dela em Clientes, no filtro Arquivadas.</p>
                            )}
                        </div>
                    )}

                    <button
                        type="button"
                        className="flex items-center gap-1 min-h-11 px-1 text-sm font-medium text-primary hover:opacity-80 active:opacity-60 transition-opacity"
                        aria-expanded={maisOpcoes}
                        onClick={() => setMaisOpcoes((aberto) => !aberto)}
                    >
                        Mais opções
                        <ChevronDown className={`h-4 w-4 transition-transform ${maisOpcoes ? "rotate-180" : ""}`} />
                    </button>

                    {maisOpcoes && (
                        <div className="space-y-4">
                            {campo("birth_date", "Aniversário", { type: "date" })}
                            {campo("email", "E-mail", { type: "email", inputMode: "email", placeholder: "email@exemplo.com", autoComplete: "off" })}
                            {campo("address", "Endereço", { placeholder: "Rua, número, bairro", autoComplete: "off" })}
                            <div className="space-y-1.5">
                                <Label htmlFor="cliente-notes" className="text-sm font-medium">Anotação</Label>
                                <Textarea
                                    id="cliente-notes"
                                    className="min-h-[72px] resize-none"
                                    placeholder="Preferências, recados, o que ela gosta"
                                    value={dados.notes}
                                    onChange={(e) => mudar("notes", e.target.value)}
                                />
                                {erros.notes && <p role="alert" className="text-caption text-destructive-text">{erros.notes}</p>}
                            </div>
                        </div>
                    )}

        </FormSheet>
    );
}
