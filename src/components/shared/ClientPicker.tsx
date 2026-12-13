import { useEffect, useState } from "react";
import { Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useClientSearch } from "@/hooks/useClientSearch";
import { ClientFormDialog } from "@/components/clients/ClientFormDialog";
import { iniciais } from "@/components/shared/ListRow";
import type { Client } from "@/hooks/useClients";

interface Props {
    value: Client | null;
    onChange: (client: Client | null) => void;
    /** Título em cima da busca. Na venda é "Quem comprou". */
    label?: string;
    /** Texto do botão que aproveita uma cliente já cadastrada com o mesmo telefone. */
    useExistingLabel: string;
}

const CLASSE_DA_LINHA = "flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const CLASSE_DAS_INICIAIS = "grid size-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-medium text-muted-foreground";

/**
 * Escolha de cliente com busca por nome ou telefone e cadastro rápido.
 * Usado na venda, no fiado avulso e na dívida antiga: os três gravam o id da cliente.
 */
export function ClientPicker({ value, onChange, label = "Cliente", useExistingLabel }: Props) {
    const [query, setQuery] = useState("");
    const [showList, setShowList] = useState(false);
    const [formOpen, setFormOpen] = useState(false);
    const { clients, isSearching, error, searchClients } = useClientSearch();

    useEffect(() => {
        if (query.length >= 2) {
            searchClients(query);
            setShowList(true);
        } else {
            setShowList(false);
        }
    }, [query, searchClients]);

    const escolher = (client: Client) => {
        onChange(client);
        setShowList(false);
        setQuery("");
    };

    return (
        <div className="space-y-3">
            <h3 className="text-base font-semibold">{label}</h3>

            {value ? (
                <div data-testid="cliente-escolhida" className="flex min-h-16 items-center gap-3 rounded-lg border border-border bg-card py-2 pl-3 pr-1">
                    <span className={CLASSE_DAS_INICIAIS}>{iniciais(value.name)}</span>
                    <div className="min-w-0 flex-1">
                        <p className="break-words text-base font-medium">{value.name}</p>
                        <p className="text-sm text-muted-foreground">{value.phone || "Sem telefone"}</p>
                    </div>
                    <Button type="button" variant="link" size="sm" className="shrink-0 px-3" onClick={() => onChange(null)}>
                        Trocar
                    </Button>
                </div>
            ) : (
                <div className="space-y-2">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                        <Input
                            aria-label="Buscar cliente"
                            placeholder="Buscar por nome ou telefone"
                            className="pl-10"
                            autoComplete="off"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                    </div>
                    {error && (
                        <p role="alert" className="text-caption text-destructive-text">A busca de clientes falhou. {error}</p>
                    )}
                    {showList && !error ? (
                        <div data-testid="clientes-achadas" className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
                            {clients.map((c) => (
                                <button type="button" key={c.id} className={`${CLASSE_DA_LINHA} min-h-14`} onClick={() => escolher(c)}>
                                    <span className={CLASSE_DAS_INICIAIS}>{iniciais(c.name)}</span>
                                    <span className="min-w-0">
                                        <span className="block break-words text-base font-medium">{c.name}</span>
                                        <span className="block text-sm text-muted-foreground">{c.phone || "Sem telefone"}</span>
                                    </span>
                                </button>
                            ))}
                            {!isSearching && clients.length === 0 && (
                                <p className="px-3 py-3 text-sm text-muted-foreground">Nenhuma cliente com esse nome ou telefone.</p>
                            )}
                            <button type="button" className={`${CLASSE_DA_LINHA} min-h-12 text-sm font-medium text-primary`} onClick={() => setFormOpen(true)}>
                                <UserPlus className="size-4 shrink-0" aria-hidden />
                                <span className="min-w-0 break-words">Cadastrar "{query.trim()}"</span>
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            className="flex min-h-11 items-center gap-1.5 rounded-full px-1 text-sm font-medium text-primary transition-opacity hover:opacity-80 active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => setFormOpen(true)}
                        >
                            <UserPlus className="size-4" aria-hidden /> Novo cliente
                        </button>
                    )}
                </div>
            )}

            <ClientFormDialog
                open={formOpen}
                onClose={() => setFormOpen(false)}
                initialName={query}
                onSaved={escolher}
                onUseExisting={escolher}
                useExistingLabel={useExistingLabel}
            />
        </div>
    );
}
