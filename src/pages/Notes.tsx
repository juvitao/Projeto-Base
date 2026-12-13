import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ChevronDown, Loader2 } from "lucide-react";
import { LoadError } from "@/components/shared/LoadError";
import { NoteItem } from "@/components/notes/NoteItem";
import { NoteEditDialog } from "@/components/notes/NoteEditDialog";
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

    const handleSave = async () => {
        const parsed = noteSchema.safeParse({ kind: tarefa ? "afazer" : "nota", content, due_on: tarefa && dueOn ? dueOn : null });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsSaving(true);
        try {
            await saveNote(parsed.data);
            setContent("");
            setDueOn("");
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
        <div className="mx-auto max-w-2xl space-y-6">
            <div>
                <h1 className="text-title">Anotações</h1>
                <p className="text-sm text-muted-foreground">O que você não pode esquecer. Só você vê.</p>
            </div>

            <div className="space-y-3 rounded-2xl border p-4 border-border bg-card">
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
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2">
                            <Switch id="nova-tarefa" checked={tarefa} onCheckedChange={setTarefa} />
                            <Label htmlFor="nova-tarefa">É uma tarefa</Label>
                        </div>
                        {tarefa && (
                            <div className="flex items-center gap-2">
                                <Label htmlFor="nova-prazo" className="text-muted-foreground">Para quando</Label>
                                <Input id="nova-prazo" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} className="w-auto" />
                            </div>
                        )}
                    </div>
                    <Button onClick={handleSave} disabled={isSaving} className="gap-1.5 active:scale-95 transition-transform">
                        {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                        Guardar
                    </Button>
                </div>
                {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
            </div>

            {isLoading ? (
                <div className="flex h-32 items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
            ) : error ? (
                <LoadError what="as anotações" message={error} onRetry={refetch} />
            ) : notes.length === 0 ? (
                <div className="rounded-2xl border p-8 text-center border-border bg-card">
                    <p className="font-semibold">Nada anotado</p>
                    <p className="text-sm text-muted-foreground">Use para lembrar encomenda, recado de cliente, o que comprar.</p>
                </div>
            ) : (
                <>
                    {grupos.aFazer.length > 0 && (
                        <section className="space-y-2" aria-labelledby="a-fazer">
                            <h2 id="a-fazer" className="text-section">A fazer</h2>
                            <div className="divide-y rounded-2xl border border-border bg-card overflow-hidden">{grupos.aFazer.map(linha)}</div>
                        </section>
                    )}
                    {grupos.anotacoes.length > 0 && (
                        <section className="space-y-2" aria-labelledby="anotacoes">
                            <h2 id="anotacoes" className="text-section">Anotações</h2>
                            <div className="divide-y rounded-2xl border border-border bg-card overflow-hidden">{grupos.anotacoes.map(linha)}</div>
                        </section>
                    )}
                    {grupos.feitas.length > 0 && (
                        <section className="space-y-2">
                            <Button
                                variant="ghost"
                                size="sm"
                                aria-expanded={feitasAbertas}
                                onClick={() => setFeitasAbertas(!feitasAbertas)}
                                className="gap-1.5 active:scale-95 transition-transform"
                            >
                                <ChevronDown className={`h-4 w-4 transition-transform ${feitasAbertas ? "rotate-180" : ""}`} />
                                Feitas ({grupos.feitas.length})
                            </Button>
                            {feitasAbertas && <div className="divide-y rounded-2xl border border-border bg-card overflow-hidden">{grupos.feitas.map(linha)}</div>}
                        </section>
                    )}
                </>
            )}

            {editando && <NoteEditDialog note={editando} onClose={() => setEditando(null)} />}
        </div>
    );
};

export default Notes;
