import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";

interface Props {
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => void;
    onCancel: () => void;
}

/** Pergunta antes de apagar. Toda lixeira do sistema passa por aqui. */
export function ConfirmDeleteDialog({ open, title, description, confirmLabel = "Excluir", onConfirm, onCancel }: Props) {
    return (
        <AlertDialog open={open} onOpenChange={(aberto) => !aberto && onCancel()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{title}</AlertDialogTitle>
                    <AlertDialogDescription>{description}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel className="active:scale-95 transition-transform">Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                        className={`${buttonVariants({ variant: "destructive" })} active:scale-95 transition-transform`}
                        onClick={onConfirm}
                    >
                        {confirmLabel}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
