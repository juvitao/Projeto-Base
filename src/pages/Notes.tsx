import { useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ChevronDown, ListTodo, Loader2, StickyNote } from "lucide-react";
import { Page, PageGrid } from "@/components/shared/Page";
import { SectionCard } from "@/components/shared/SectionCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { LoadError } from "@/components/shared/LoadError";
import { SwitchField } from "@/components/shared/SwitchField";
import { NoteItem } from "@/components/notes/NoteItem";
import { NoteEditSheet } from "@/components/notes/NoteEditSheet";
import { useToast } from "@/hooks/use-toast";
import { useNoteActions, useNotes, type Anotacao } from "@/hooks/useNotes";
import { traduzErro } from "@/lib/errors";
import { noteSchema } from "@/lib/schemas/note";
import { primeiraMensagem } from "@/lib/schemas/common";

/** Afazer com prazo vem primeiro, do mais próximo ao mais distante; sem prazo, o mais novo em cima. */
function ordemDosAfazeres(a: Anotacao, b: Anotacao): number {
    if (a.due_on && b.due_on) return a.due_on.localeCompare(b.due_on);
    if (a.due_on) return -1;
    if (b.due_on) return 1;
    return b.created_at.localeCompare(a.created_at);
}

const Notes = () => {
    const { toast } = useToast();
    const { notes, isLoading, error, refetch } = useNotes();
    const { saveNote, toggleDone } = useNoteActions();
    const [content, setContent] = useState("");
    const [tarefa, setTarefa] = useState(false);
    const [dueOn, setDueOn] = useState("");
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [feitasAbertas, setFeitasAbertas] = useState(false);
    const [editando, setEditando] = useState<Anotacao | null>(null);

    const grupos = useMemo(() => ({
        aFazer: notes.filter((n) => n.kind === "afazer" && !n.done_at).sort(ordemDosAfazeres),
        anotacoes: notes.filter((n) => n.kind === "nota"),
        feitas: notes
            .filter((n) => n.kind === "afazer" && n.done_at)
            .sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? "")),
    }), [notes]);

    const handleSave = async (e: FormEvent) => {
        e.preventDefault();
        const parsed = noteSchema.safeParse({ kind: tarefa ? "afazer" : "nota", content, due_on: tarefa && dueOn ? dueOn : null });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsSaving(true);
        try {
            await saveNote(parsed.data);
            // O campo volta ao começo: vazio e como anotação simples
            setContent("");
            setDueOn("");
            setTarefa(false);
        } catch (err) {
            toast({ title: "A anotação não foi guardada", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggle = async (id: string, feito: boolean) => {
        try {
            await toggleDone(id, feito);
        } catch (err) {
            toast({ title: feito ? "Não deu para marcar como feito" : "Não deu para desmarcar", description: traduzErro(err), variant: "destructive" });
        }
    };

    const linha = (n: Anotacao) => (
        <NoteItem
            key={n.id}
            note={n}
            onToggle={n.kind === "afazer" ? (feito) => handleToggle(n.id, feito) : undefined}
            onOpen={() => setEditando(n)}
        />
    );

    return (
        <Page title="Anotações" subtitle="O que você não pode esquecer. Só você vê.">
            <SectionCard title="Novo lembrete" className="h-auto">
                <form onSubmit={handleSave} noValidate className="space-y-3 p-4">
                    <Label htmlFor="nova-anotacao" className="sr-only">Escreva um lembrete</Label>
                    <Textarea
                        id="nova-anotacao"
                        placeholder="Escreva um lembrete"
                        value={content}
                        onChange={(e) => { setContent(e.target.value); setFormError(null); }}
                        rows={2}
                        maxLength={5000}
                        className="resize-none"
                    />
                    {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                        <SwitchField id="nova-tarefa" title="É uma tarefa" checked={tarefa} onCheckedChange={setTarefa} className="lg:w-52" />
                        {tarefa && (
                            <div className="flex items-center gap-3">
                                <Label htmlFor="nova-prazo" className="shrink-0 text-base font-medium">Para quando</Label>
                                <Input id="nova-prazo" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} className="lg:w-44" />
                            </div>
                        )}
                        <Button type="submit" disabled={isSaving} className="lg:ml-auto">
                            {isSaving && <Loader2 className="animate-spin" />}
                            Guardar
                        </Button>
                    </div>
                </form>
            </SectionCard>

            {error ? (
                <LoadError what="as anotações" message={error} onRetry={refetch} />
            ) : (
                <PageGrid>
                    <SectionCard title="A fazer">
                        {isLoading ? (
                            <ListSkeleton />
                        ) : (
                            <>
                                {grupos.aFazer.length === 0 && (
                                    <EmptyState icon={ListTodo} title="Nenhuma tarefa por fazer" text={'Para criar uma, ligue a chave "É uma tarefa" antes de guardar.'} />
                                )}
                                {grupos.aFazer.map(linha)}
                                {grupos.feitas.length > 0 && (
                                    <button
                                        type="button"
                                        aria-expanded={feitasAbertas}
                                        onClick={() => setFeitasAbertas(!feitasAbertas)}
                                        className="flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left text-base font-medium transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                                    >
                                        Feitas ({grupos.feitas.length})
                                        <ChevronDown className={`size-5 shrink-0 text-muted-foreground transition-transform ${feitasAbertas ? "rotate-180" : ""}`} aria-hidden />
                                    </button>
                                )}
                                {feitasAbertas && grupos.feitas.map(linha)}
                            </>
                        )}
                    </SectionCard>
                    <SectionCard title="Anotações">
                        {isLoading ? (
                            <ListSkeleton />
                        ) : grupos.anotacoes.length === 0 ? (
                            <EmptyState icon={StickyNote} title="Nada anotado" text="Use para lembrar encomenda, recado de cliente, o que comprar." />
                        ) : (
                            grupos.anotacoes.map(linha)
                        )}
                    </SectionCard>
                </PageGrid>
            )}

            {editando && <NoteEditSheet note={editando} onClose={() => setEditando(null)} />}
        </Page>
    );
};

export default Notes;
