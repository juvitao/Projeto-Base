import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Minus, Plus } from "lucide-react";

import { DailyCashPanel } from "@/components/financial/DailyCashPanel";
import { EntryFormDialog } from "@/components/financial/EntryFormDialog";
import { EntriesTable } from "@/components/financial/EntriesTable";
import { useFinancialEntries, type FinancialEntry } from "@/hooks/useFinancialEntries";

type Tipo = "income" | "expense";

const Financial = () => {
    const { entries, isLoading, error, refetch, saveEntry, deleteEntry } = useFinancialEntries();
    // Formulário aberto: o tipo do lançamento e, na edição, qual está sendo alterado
    const [formulario, setFormulario] = useState<{ tipo: Tipo; editando: FinancialEntry | null } | null>(null);

    const tabela = (tipo: Tipo) => (
        <EntriesTable
            entries={entries.filter((e) => e.type === tipo)}
            isLoading={isLoading}
            error={error}
            onRetry={refetch}
            type={tipo}
            onEdit={(e) => setFormulario({ tipo, editando: e })}
            onDelete={deleteEntry}
        />
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-semibold tracking-tight">Loja</h1>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setFormulario({ tipo: "income", editando: null })} className="gap-1.5 active:scale-95 transition-transform">
                        <Plus className="h-4 w-4" /> Anotar entrada
                    </Button>
                    <Button onClick={() => setFormulario({ tipo: "expense", editando: null })} className="gap-1.5 active:scale-95 transition-transform">
                        <Minus className="h-4 w-4" /> Anotar gasto
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="hoje" className="space-y-4">
                <TabsList className="grid w-full grid-cols-3 h-auto">
                    <TabsTrigger value="hoje" className="py-2">Hoje</TabsTrigger>
                    <TabsTrigger value="income" className="py-2">Receitas</TabsTrigger>
                    <TabsTrigger value="expenses" className="py-2">Despesas</TabsTrigger>
                </TabsList>

                <TabsContent value="hoje">
                    <DailyCashPanel />
                </TabsContent>
                <TabsContent value="income">{tabela("income")}</TabsContent>
                <TabsContent value="expenses">{tabela("expense")}</TabsContent>
            </Tabs>

            {formulario && (
                <EntryFormDialog
                    open
                    onClose={() => setFormulario(null)}
                    onSave={(dados) => saveEntry(dados, formulario.editando?.id)}
                    type={formulario.tipo}
                    editData={formulario.editando}
                />
            )}
        </div>
    );
};

export default Financial;
