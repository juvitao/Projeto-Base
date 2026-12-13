import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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

/** Edição de uma anotação. Montar só enquanto aberta: o estado nasce da anotação recebida. */
export function NoteEditDialog({ note, onClose }: Props) {
    const { toast } = useToast();
    const { saveNote, deleteNote } = useNoteActions();
    const [content, setContent] = useState(note.content);
    const [tarefa, setTarefa] = useState(note.kind === "afazer");
    const [dueOn, setDueOn] = useState(note.due_on ?? "");
    const [formError, setFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [confirmando, setConfirmando] = useState(false);

    const handleSave = async () => {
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
            <Dialog open onOpenChange={(v) => !v && !isSubmitting && onClose()}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Editar anotação</DialogTitle>
                        <DialogDescription>Só você vê o que anota aqui.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="nota-texto">Texto</Label>
                            <Textarea id="nota-texto" value={content} onChange={(e) => setContent(e.target.value)} rows={5} maxLength={5000} />
                        </div>
                        <div className="flex items-center gap-3">
                            <Switch id="nota-tarefa" checked={tarefa} onCheckedChange={setTarefa} />
                            <Label htmlFor="nota-tarefa">É uma tarefa</Label>
                        </div>
                        {tarefa && (
                            <div className="space-y-1.5">
                                <Label htmlFor="nota-prazo">Para quando (opcional)</Label>
                                <Input id="nota-prazo" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
                            </div>
                        )}
                        {formError && <p role="alert" className="text-sm text-destructive-text">{formError}</p>}
                    </div>
                    <DialogFooter className="gap-2 sm:justify-between">
                        <Button
                            variant="ghost"
                            onClick={() => setConfirmando(true)}
                            disabled={isSubmitting}
                            className="gap-1.5 text-destructive-text hover:text-destructive-text active:scale-95 transition-transform"
                        >
                            <Trash2 className="h-4 w-4" /> Apagar
                        </Button>
                        <Button onClick={handleSave} disabled={isSubmitting} className="gap-1.5 active:scale-95 transition-transform">
                            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            Salvar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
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
