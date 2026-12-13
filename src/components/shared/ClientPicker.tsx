import { useEffect, useState } from "react";
import { Search, User, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClientSearch } from "@/hooks/useClientSearch";
import { ClientFormDialog } from "@/components/clients/ClientFormDialog";
import type { Client } from "@/hooks/useClients";

interface Props {
    value: Client | null;
    onChange: (client: Client | null) => void;
    /** Texto do botão que aproveita uma cliente já cadastrada com o mesmo telefone. */
    useExistingLabel: string;
}

/**
 * Escolha de cliente com busca por nome ou telefone e cadastro rápido.
 * Usado na venda, no fiado avulso e na dívida antiga: os três gravam o id da cliente.
 */
export function ClientPicker({ value, onChange, useExistingLabel }: Props) {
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
            <div className="flex items-center justify-between">
                <Label className="text-sm font-bold">Cliente</Label>
                <Button type="button" variant="ghost" size="sm" className="h-7 text-xs gap-1 active:scale-95 transition-transform" onClick={() => setFormOpen(true)}>
                    <UserPlus className="h-3.5 w-3.5" /> Novo cliente
                </Button>
            </div>

            {value ? (
                <div className="flex items-center justify-between bg-muted/50 p-3 rounded-lg">
                    <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{value.name}</p>
                        <p className="text-xs text-muted-foreground">{value.phone || "Sem telefone"}</p>
                    </div>
                    <Button type="button" variant="ghost" size="sm" className="active:scale-95 transition-transform" onClick={() => onChange(null)}>
                        Trocar
                    </Button>
                </div>
            ) : (
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        aria-label="Buscar cliente"
                        placeholder="Buscar cliente por nome ou telefone"
                        className="pl-9 h-10 rounded-xl bg-muted/30 border-border/50 focus:bg-background transition-transform"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onFocus={() => query.length >= 2 && setShowList(true)}
                    />
                    {error && (
                        <p role="alert" className="mt-1.5 text-xs text-destructive">A busca de clientes falhou. {error}</p>
                    )}
                    {showList && !error && !isSearching && clients.length === 0 && (
                        <p className="mt-1.5 text-xs text-muted-foreground">Nenhuma cliente com esse nome ou telefone.</p>
                    )}
                    {showList && clients.length > 0 && (
                        <div className="absolute z-50 top-full left-0 right-0 mt-1.5 bg-popover border border-border/50 rounded-xl shadow-xl max-h-48 overflow-auto p-1">
                            {clients.map((c) => (
                                <button
                                    type="button"
                                    key={c.id}
                                    className="w-full text-left px-3 py-2.5 hover:bg-primary/5 active:bg-primary/10 rounded-lg text-sm transition-transform flex items-center gap-3"
                                    onClick={() => escolher(c)}
                                >
                                    <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
                                        <User className="w-3 h-3" />
                                    </div>
                                    <div>
                                        <span className="font-medium block">{c.name}</span>
                                        <span className="text-muted-foreground text-xs">{c.phone}</span>
                                    </div>
                                </button>
                            ))}
                        </div>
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
