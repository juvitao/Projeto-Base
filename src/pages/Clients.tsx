import { useMemo, useState } from "react";
import { AlertCircle, ChevronRight, Loader2, Plus, Search, Upload, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ClientDetailModal } from "@/components/clients/ClientDetailModal";
import { ClientFormDialog } from "@/components/clients/ClientFormDialog";
import { BulkClientImportDialog } from "@/components/clients/BulkClientImportDialog";
import { LoadError } from "@/components/shared/LoadError";
import { formatBRL } from "@/lib/financial-utils";
import { addDays, formatDateBR, getTodayStringInBrazil, toBrazilDay } from "@/lib/dateUtils";
import { useClients, type ClienteDaLista } from "@/hooks/useClients";

type Filtro = "todas" | "devendo" | "sumidas" | "arquivadas";

const DIAS_SEM_COMPRAR = 60;
const POR_PAGINA = 50;

const semAcento = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase();
}

const Clients = () => {
  const { clients, isLoading, error: loadError, refetch } = useClients();
  const [searchQuery, setSearchQuery] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [visiveis, setVisiveis] = useState(POR_PAGINA);
  const [formOpen, setFormOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);

  const grupos = useMemo(() => {
    const limite = addDays(getTodayStringInBrazil(), -DIAS_SEM_COMPRAR);
    const ativas = clients.filter((c) => !c.archived_at);
    return {
      todas: ativas,
      devendo: ativas.filter((c) => c.open_balance > 0),
      // Quem já comprou e está há 60 dias ou mais sem voltar. Quem nunca comprou não entra.
      sumidas: ativas.filter((c) => c.last_sale_at && toBrazilDay(c.last_sale_at) <= limite),
      arquivadas: clients.filter((c) => !!c.archived_at),
    } satisfies Record<Filtro, ClienteDaLista[]>;
  }, [clients]);

  const filtradas = useMemo(() => {
    const termo = semAcento(searchQuery.trim());
    const digitos = searchQuery.replace(/\D/g, "");
    if (!termo) return grupos[filtro];
    return grupos[filtro].filter((c) =>
      semAcento(c.name).includes(termo) ||
      (digitos.length >= 2 && (c.phone_normalized ?? "").includes(digitos)));
  }, [grupos, filtro, searchQuery]);

  const selecionada = clients.find((c) => c.id === selectedClientId) ?? null;

  const pilulas: { id: Filtro; rotulo: string }[] = [
    { id: "todas", rotulo: "Todas" },
    { id: "devendo", rotulo: `Devendo ${grupos.devendo.length}` },
    { id: "sumidas", rotulo: `Sem comprar há ${DIAS_SEM_COMPRAR} dias ${grupos.sumidas.length}` },
    { id: "arquivadas", rotulo: `Arquivadas ${grupos.arquivadas.length}` },
  ];

  const escolherFiltro = (novo: Filtro) => {
    setFiltro(novo);
    setVisiveis(POR_PAGINA);
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto px-4 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
          <p className="text-muted-foreground text-sm">
            {grupos.todas.length === 1 ? "1 cliente cadastrada" : `${grupos.todas.length} clientes cadastradas`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setBulkImportOpen(true)} className="h-11 px-4 gap-2 active:scale-95 transition-transform">
            <Upload className="w-4 h-4" /> Importar clientes
          </Button>
          <Button onClick={() => setFormOpen(true)} className="h-11 px-5 gap-2 active:scale-95 transition-transform">
            <Plus className="w-4 h-4" /> Novo cliente
          </Button>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          aria-label="Buscar por nome ou telefone"
          placeholder="Buscar por nome ou telefone"
          className="pl-9 h-11"
          value={searchQuery}
          onChange={(e) => { setSearchQuery(e.target.value); setVisiveis(POR_PAGINA); }}
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrar clientes">
        {pilulas.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={filtro === p.id}
            onClick={() => escolherFiltro(p.id)}
            className={`h-11 rounded-full px-4 text-sm font-medium whitespace-nowrap border transition-colors active:scale-95 ${
              filtro === p.id
                ? "bg-foreground text-background border-foreground hover:opacity-90"
                : "bg-card text-foreground border-border hover:bg-muted"
            }`}
          >
            {p.rotulo}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm">Carregando clientes...</p>
        </div>
      ) : loadError ? (
        <LoadError what="as clientes" message={loadError} onRetry={() => refetch()} />
      ) : filtradas.length === 0 ? (
        <div className="flex flex-col items-center text-center px-6 py-10 gap-2 border rounded-2xl bg-card">
          <div className="size-14 rounded-full bg-muted grid place-items-center">
            <Users className="w-6 h-6 text-muted-foreground" />
          </div>
          {clients.length === 0 ? (
            <>
              <p className="font-semibold">Nenhuma cliente ainda</p>
              <p className="text-sm text-muted-foreground">Cadastre a primeira para vender no fiado e cobrar depois.</p>
            </>
          ) : searchQuery.trim() ? (
            <p className="font-semibold">Ninguém com esse nome ou telefone</p>
          ) : filtro === "devendo" ? (
            <p className="font-semibold">Ninguém está devendo</p>
          ) : filtro === "sumidas" ? (
            <p className="font-semibold">Ninguém está há {DIAS_SEM_COMPRAR} dias sem comprar</p>
          ) : filtro === "arquivadas" ? (
            <p className="font-semibold">Nenhuma cliente arquivada</p>
          ) : (
            <p className="font-semibold">Todas as clientes estão arquivadas</p>
          )}
        </div>
      ) : (
        <>
          <div className="bg-card border rounded-2xl overflow-hidden divide-y">
            {filtradas.slice(0, visiveis).map((client) => (
              <button
                key={client.id}
                type="button"
                className="flex w-full items-center gap-3 px-4 min-h-16 py-2 text-left hover:bg-muted active:bg-border transition-colors"
                onClick={() => setSelectedClientId(client.id)}
              >
                <span className="size-10 rounded-full bg-muted text-muted-foreground grid place-items-center text-sm font-medium shrink-0">
                  {iniciais(client.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-medium truncate">{client.name}</span>
                  <span className="block text-sm text-muted-foreground truncate">
                    {client.last_sale_at ? `Última compra ${formatDateBR(client.last_sale_at)}` : "Ainda não comprou"}
                    {client.phone ? `, ${client.phone}` : ""}
                  </span>
                </span>
                <span className="text-right shrink-0 space-y-1">
                  <span className="block text-sm font-semibold tabular-nums">
                    {client.open_balance > 0 ? `Deve ${formatBRL(client.open_balance)}` : "Em dia"}
                  </span>
                  {client.overdue_balance > 0 && (
                    <span className="inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium bg-destructive/10 text-destructive">
                      <AlertCircle className="w-3.5 h-3.5" /> Atrasado {formatBRL(client.overdue_balance)}
                    </span>
                  )}
                </span>
                <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
          {filtradas.length > visiveis && (
            <Button variant="ghost" className="w-full h-11 text-primary active:scale-95 transition-transform" onClick={() => setVisiveis((n) => n + POR_PAGINA)}>
              Mostrar mais ({filtradas.length - visiveis} restantes)
            </Button>
          )}
        </>
      )}

      <ClientDetailModal
        client={selecionada}
        onClose={() => setSelectedClientId(null)}
        onOpenOther={setSelectedClientId}
      />

      <ClientFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={(criada) => setSelectedClientId(criada.id)}
        onUseExisting={(outra) => setSelectedClientId(outra.id)}
        useExistingLabel="Abrir o cadastro dela"
        offerArchived
      />

      <BulkClientImportDialog open={bulkImportOpen} onClose={() => setBulkImportOpen(false)} />
    </div>
  );
};

export default Clients;
