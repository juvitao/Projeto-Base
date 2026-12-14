import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useIsDesktop } from "@/hooks/useIsDesktop";

interface Props {
    open: boolean;
    onClose: () => void;
    title: string;
    /** Frase de apoio embaixo do título. */
    description?: ReactNode;
    /** Rodapé fixo: o botão principal da folha (um só, de largura total) e, se preciso, um secundário. */
    footer?: ReactNode;
    /** Com `onSubmit`, a folha inteira vira um formulário: o botão do rodapé usa type="submit". */
    onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
    /** Enquanto salva: trava o fechar por X, toque fora e Esc. */
    busy?: boolean;
    children: ReactNode;
    "data-testid"?: string;
}

/**
 * Único componente de detalhe e de formulário: folha de 440 px pela direita no computador
 * e gaveta de baixo no celular. Cabeçalho e rodapé fixos, miolo rolável.
 */
export function FormSheet({ open, onClose, title, description, footer, onSubmit, busy = false, children, "data-testid": testId }: Props) {
    const computador = useIsDesktop();
    // Formulário com algo digitado: fechar pede confirmação, e fechar/recarregar a aba avisa o navegador.
    const [sujo, setSujo] = useState(false);
    const [confirmarSaida, setConfirmarSaida] = useState(false);
    useEffect(() => { if (open) setSujo(false); }, [open]);
    useEffect(() => {
        if (!open || !sujo) return;
        const avisar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
        window.addEventListener("beforeunload", avisar);
        return () => window.removeEventListener("beforeunload", avisar);
    }, [open, sujo]);
    const pedirFechar = () => {
        if (busy) return;
        if (onSubmit && sujo) setConfirmarSaida(true);
        else onClose();
    };
    const miolo = (
        <>
            <div className="shrink-0 border-b border-border px-4 pb-3 pr-14 pt-4 lg:px-5 lg:pr-14">
                <SheetTitle className="text-section">{title}</SheetTitle>
                {description && <SheetDescription className="mt-0.5">{description}</SheetDescription>}
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 lg:px-5">{children}</div>
            {footer && (
                <div className="flex shrink-0 flex-col gap-2 border-t border-border px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 lg:px-5 [&>button]:w-full">
                    {footer}
                </div>
            )}
        </>
    );
    return (
        <>
        <Sheet open={open} onOpenChange={(aberto) => !aberto && pedirFechar()}>
            <SheetContent
                side={computador ? "right" : "bottom"}
                data-testid={testId}
                // A folha abre sem pôr o cursor no primeiro campo (no celular isso sobe o teclado por cima de tudo); campo com autoFocus continua valendo
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    const folha = e.currentTarget as HTMLElement;
                    if (!folha.contains(document.activeElement)) folha.focus();
                }}
                {...(description ? {} : { "aria-describedby": undefined })}
                className={cn(
                    "flex flex-col gap-0 p-0 outline-none",
                    computador ? "w-[clamp(440px,50vw,820px)] max-w-full sm:max-w-full" : "max-h-[92dvh] rounded-t-3xl before:mx-auto before:mt-2 before:block before:h-1 before:w-9 before:shrink-0 before:rounded-full before:bg-border",
                )}
            >
                {onSubmit ? (
                    <form onSubmit={(e) => { e.stopPropagation(); onSubmit(e); }} onInput={() => setSujo(true)} onChange={() => setSujo(true)} noValidate className="flex min-h-0 flex-1 flex-col">{miolo}</form>
                ) : (
                    <div className="flex min-h-0 flex-1 flex-col">{miolo}</div>
                )}
            </SheetContent>
        </Sheet>
        <AlertDialog open={confirmarSaida} onOpenChange={setConfirmarSaida}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Sair sem salvar?</AlertDialogTitle>
                    <AlertDialogDescription>O que você escreveu aqui vai se perder.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Continuar escrevendo</AlertDialogCancel>
                    <AlertDialogAction onClick={() => { setConfirmarSaida(false); setSujo(false); onClose(); }}>Sair sem salvar</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
        </>
    );
}
