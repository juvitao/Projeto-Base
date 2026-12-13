import { useMemo, useState } from "react";
import { AlertCircle, Plus, Search, Upload, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ClientDetailSheet } from "@/components/clients/ClientDetailSheet";
import { ClientFormDialog } from "@/components/clients/ClientFormDialog";
import { BulkClientImportSheet } from "@/components/clients/BulkClientImportSheet";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterPills } from "@/components/shared/FilterPills";
import { ListRow, iniciais } from "@/components/shared/ListRow";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { LoadError } from "@/components/shared/LoadError";
import { Page, PageSplit } from "@/components/shared/Page";
import { SectionCard } from "@/components/shared/SectionCard";
import { StatusTag } from "@/components/shared/StatusTag";
import { formatBRL } from "@/lib/financial-utils";
import { addDays, formatDateBR, getTodayStringInBrazil, toBrazilDay } from "@/lib/dateUtils";
import { useClients, type ClienteDaLista } from "@/hooks/useClients";

type Filtro = "todas" | "devendo" | "sumidas" | "arquivadas";

const DIAS_SEM_COMPRAR = 60;
const POR_PAGINA = 50;

const TITULO: Record<Filtro, string> = {
  todas: "Minhas clientes",
  devendo: "Quem está devendo",
  sumidas: `Sem comprar há ${DIAS_SEM_COMPRAR} dias`,
  arquivadas: "Clientes arquivadas",
};

const semAcento = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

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

  // Só aparece a pílula que tem alguém dentro (e a que está escolhida)
  const pilulas = ([
    { id: "todas", label: "Todas" },
    { id: "devendo", label: `Devendo ${grupos.devendo.length}` },
    { id: "sumidas", label: `Sumidas ${grupos.sumidas.length}` },
    { id: "arquivadas", label: `Arquivadas ${grupos.arquivadas.length}` },
  ] satisfies { id: Filtro; label: string }[]).filter((p) => p.id === "todas" || p.id === filtro || grupos[p.id].length > 0);

  const escolherFiltro = (novo: Filtro) => {
    setFiltro(novo);
    setVisiveis(POR_PAGINA);
  };

  const vazio = clients.length === 0
    ? { titulo: "Nenhuma cliente ainda", texto: "Cadastre a primeira para vender no fiado e cobrar depois." }
    : searchQuery.trim()
      ? { titulo: "Ninguém com esse nome ou telefone", texto: "Confira como escreveu ou cadastre como nova cliente." }
      : filtro === "devendo"
        ? { titulo: "Ninguém está devendo" }
        : filtro === "sumidas"
          ? { titulo: `Ninguém está há ${DIAS_SEM_COMPRAR} dias sem comprar` }
          : filtro === "arquivadas"
            ? { titulo: "Nenhuma cliente arquivada" }
            : { titulo: "Todas as clientes estão arquivadas" };

  return (
    <Page
      title="Clientes"
      subtitle={grupos.todas.length === 1 ? "1 cliente cadastrada" : `${grupos.todas.length} clientes cadastradas`}
      action={<Button onClick={() => setFormOpen(true)}><Plus /> Novo cliente</Button>}
    >
      <PageSplit
        main={
      <SectionCard title={TITULO[filtro]} data-testid="lista-de-clientes">
        <div className="space-y-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              aria-label="Buscar por nome ou telefone"
              placeholder="Buscar por nome ou telefone"
              className="pl-10"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setVisiveis(POR_PAGINA); }}
            />
          </div>
          {pilulas.length > 1 && (
            <FilterPills<Filtro> label="Filtrar clientes" options={pilulas} value={filtro} onChange={escolherFiltro} />
          )}
        </div>

        {isLoading ? (
          <ListSkeleton />
        ) : loadError ? (
          <LoadError what="as clientes" message={loadError} onRetry={() => refetch()} className="rounded-none border-0" />
        ) : filtradas.length === 0 ? (
          <EmptyState icon={Users} title={vazio.titulo} text={vazio.texto} />
        ) : (
          filtradas.slice(0, visiveis).map((client) => (
            <ListRow
              key={client.id}
              data-testid="cliente"
              leading={iniciais(client.name)}
              title={client.name}
              subtitle={client.last_sale_at ? `Última compra ${formatDateBR(client.last_sale_at)}` : client.total_purchased > 0 ? `Já comprou ${formatBRL(client.total_purchased)}` : "Ainda não comprou"}
              value={client.open_balance > 0 ? `Deve ${formatBRL(client.open_balance)}` : "Em dia"}
              tag={client.overdue_balance > 0 ? <StatusTag tone="perigo" icon={AlertCircle}>Atrasado</StatusTag> : undefined}
              onClick={() => setSelectedClientId(client.id)}
            />
          ))
        )}
        {!isLoading && !loadError && filtradas.length > visiveis && (
          <Button variant="link" className="w-full rounded-none" onClick={() => setVisiveis((n) => n + POR_PAGINA)}>
            Mostrar mais {Math.min(POR_PAGINA, filtradas.length - visiveis)}
          </Button>
        )}
      </SectionCard>
        }
        aside={
      <SectionCard title="Tem as clientes em uma planilha?">
        <ListRow
          leading={<Upload aria-hidden />}
          title="Importar clientes"
          subtitle="Traga várias de uma vez, por arquivo ou lista colada"
          onClick={() => setBulkImportOpen(true)}
        />
      </SectionCard>
        }
      />

      <ClientDetailSheet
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

      <BulkClientImportSheet open={bulkImportOpen} onClose={() => setBulkImportOpen(false)} />
    </Page>
  );
};

export default Clients;
