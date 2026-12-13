import { useState, type FormEvent } from "react";
import { FormSheet } from "@/components/shared/FormSheet";
import { SwitchField } from "@/components/shared/SwitchField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Trash2 } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/shared/ConfirmDeleteDialog";
import { useToast } from "@/hooks/use-toast";
import { useNoteActions, type Anotacao } from "@/hooks/useNotes";
import { traduzErro } from "@/lib/errors";
import { noteSchema } from "@/lib/schemas/note";
import { primeiraMensagem } from "@/lib/schemas/common";

interface Props {
    note: Anotacao;
    onClose: () => void;
}

/** Folha de edição de uma anotação. Montar só enquanto aberta: o estado nasce da anotação recebida. */
export function NoteEditSheet({ note, onClose }: Props) {
    const { toast } = useToast();
    const { saveNote, deleteNote } = useNoteActions();
    const [content, setContent] = useState(note.content);
    const [tarefa, setTarefa] = useState(note.kind === "afazer");
    const [dueOn, setDueOn] = useState(note.due_on ?? "");
    const [formError, setFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [confirmando, setConfirmando] = useState(false);

    const handleSave = async (e: FormEvent) => {
        e.preventDefault();
        const parsed = noteSchema.safeParse({ kind: tarefa ? "afazer" : "nota", content, due_on: dueOn || null });
        if (!parsed.success) {
            setFormError(primeiraMensagem(parsed.error));
            return;
        }
        setFormError(null);
        setIsSubmitting(true);
        try {
            await saveNote(parsed.data, note.id);
            toast({ title: "Anotação salva" });
            onClose();
        } catch (err) {
            toast({ title: "A anotação não foi salva", description: traduzErro(err), variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async () => {
        setConfirmando(false);
        setIsSubmitting(true);
        try {
            await deleteNote(note.id);
            toast({ title: "Anotação apagada" });
            onClose();
        } catch (err) {
            toast({ title: "A anotação não foi apagada", description: traduzErro(err), variant: "destructive" });
            setIsSubmitting(false);
        }
    };

    return (
        <>
            <FormSheet
                open
                onClose={onClose}
                title="Editar anotação"
                description="Só você vê o que anota aqui."
                onSubmit={handleSave}
                busy={isSubmitting}
                footer={
                    <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting && <Loader2 className="animate-spin" />}
                        Salvar
                    </Button>
                }
            >
                <div className="space-y-2">
                    <Label htmlFor="nota-texto">Texto</Label>
                    <Textarea id="nota-texto" value={content} onChange={(e) => setContent(e.target.value)} rows={5} maxLength={5000} />
                </div>
                <SwitchField id="nota-tarefa" title="É uma tarefa" checked={tarefa} onCheckedChange={setTarefa} />
                {tarefa && (
                    <div className="space-y-2">
                        <Label htmlFor="nota-prazo">Para quando (opcional)</Label>
                        <Input id="nota-prazo" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
                    </div>
                )}
                {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
                <div>
                    <Button type="button" variant="link" size="sm" className="-ml-2 px-2 text-destructive-text" onClick={() => setConfirmando(true)} disabled={isSubmitting}>
                        <Trash2 /> Apagar esta anotação
                    </Button>
                </div>
            </FormSheet>
            <ConfirmDeleteDialog
                open={confirmando}
                title="Apagar esta anotação?"
                description="Ela some de vez. Não dá para desfazer."
                confirmLabel="Apagar"
                onConfirm={handleDelete}
                onCancel={() => setConfirmando(false)}
            />
        </>
    );
}
