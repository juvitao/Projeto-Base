import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronRight, HandCoins, Home, LogOut, Menu, Plus, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ThemeSwitch } from "@/components/shared/ThemeSwitch";
import { useAuth } from "@/contexts/AuthContext";
import { ITEM_CONFIGURACOES, ITENS_DA_LOJA, ITENS_PESSOAIS, rotaAtiva, type ItemDeMenu } from "@/components/navItems";

interface Props {
    onNewSale: () => void;
    /** Parcelas atrasadas, para o selo em Cobranças. */
    atrasadas: number;
    /** Há conta pessoal vencida: "Mais" ganha um ponto de aviso. */
    contaPessoalVencida: boolean;
}

const NA_BARRA = ["/", "/clients", "/receivables"];
const CLASSE_DO_ITEM =
    "relative flex flex-col items-center justify-center gap-1 text-caption font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:opacity-70";

/** Barra inferior do celular: Início, Clientes, Vender, Cobranças e Mais, sempre com nome. */
export function BottomNav({ onNewSale, atrasadas, contaPessoalVencida }: Props) {
    const { pathname } = useLocation();
    const { signOut } = useAuth();
    const [maisAberto, setMaisAberto] = useState(false);

    // "Mais" fica marcado quando a tela aberta é uma das que moram dentro dele
    const telaDoMais = !NA_BARRA.some((url) => rotaAtiva(url, pathname));

    const atalho = (url: string, titulo: string, Icone: LucideIcon, selo = 0) => {
        const ativo = rotaAtiva(url, pathname);
        return (
            <Link to={url} aria-current={ativo ? "page" : undefined} className={cn(CLASSE_DO_ITEM, ativo ? "text-primary" : "text-muted-foreground")}>
                <span className="relative">
                    <Icone className="size-6" aria-hidden />
                    {selo > 0 && (
                        <span className="absolute -right-3 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-destructive px-1 text-caption font-medium leading-none text-destructive-foreground tabular-nums" aria-label={`${selo} atrasadas`}>
                            {selo > 99 ? "99+" : selo}
                        </span>
                    )}
                </span>
                {titulo}
            </Link>
        );
    };

    const linhaDoMais = ({ title, url, icon: Icone }: ItemDeMenu) => (
        <Link
            key={url}
            to={url}
            onClick={() => setMaisAberto(false)}
            aria-current={rotaAtiva(url, pathname) ? "page" : undefined}
            className="flex min-h-14 items-center gap-3 px-4 text-base font-medium transition-colors hover:bg-muted active:bg-border"
        >
            <Icone className="size-5 text-muted-foreground" aria-hidden />
            <span className="flex-1">{title}</span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
        </Link>
    );

    return (
        <>
            <nav
                aria-label="Atalhos"
                className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(64px+env(safe-area-inset-bottom))] grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] shadow-float lg:hidden"
            >
                {atalho("/", "Início", Home)}
                {atalho("/clients", "Clientes", Users)}
                <button type="button" onClick={onNewSale} className={cn(CLASSE_DO_ITEM, "justify-end pb-2 text-foreground")} data-testid="barra-vender">
                    <span className="absolute -top-5 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-float transition-transform duration-150 ease-out active:scale-[0.97] motion-reduce:transform-none">
                        <Plus className="size-6" aria-hidden />
                    </span>
                    Vender
                </button>
                {atalho("/receivables", "Cobranças", HandCoins, atrasadas)}
                <button
                    type="button"
                    onClick={() => setMaisAberto(true)}
                    aria-expanded={maisAberto}
                    className={cn(CLASSE_DO_ITEM, telaDoMais ? "text-primary" : "text-muted-foreground")}
                >
                    <span className="relative">
                        <Menu className="size-6" aria-hidden />
                        {contaPessoalVencida && <span className="absolute -right-1 -top-0.5 size-2 rounded-full bg-destructive" aria-label="Conta pessoal atrasada" />}
                    </span>
                    Mais
                </button>
            </nav>

            <Sheet open={maisAberto} onOpenChange={setMaisAberto}>
                <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-3xl p-0 pb-[max(16px,env(safe-area-inset-bottom))] lg:hidden">
                    <SheetHeader className="px-4 pb-2 pt-5 text-left">
                        <SheetTitle className="text-section">Mais</SheetTitle>
                        <SheetDescription className="sr-only">Outras telas do Vora</SheetDescription>
                    </SheetHeader>
                    <div className="divide-y divide-border">
                        {ITENS_DA_LOJA.filter((i) => !NA_BARRA.includes(i.url)).map(linhaDoMais)}
                    </div>
                    <p className="border-t border-border px-4 pb-1 pt-4 text-caption font-medium text-muted-foreground">Pessoal</p>
                    <div className="divide-y divide-border">{ITENS_PESSOAIS.map(linhaDoMais)}</div>
                    <div className="divide-y divide-border border-t border-border">
                        {linhaDoMais(ITEM_CONFIGURACOES)}
                        <div className="px-4 py-1.5"><ThemeSwitch id="modo-escuro-mais" /></div>
                        <button
                            type="button"
                            onClick={() => { setMaisAberto(false); signOut(); }}
                            className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-base font-medium transition-colors hover:bg-muted active:bg-border"
                        >
                            <LogOut className="size-5 text-muted-foreground" aria-hidden /> Sair
                        </button>
                    </div>
                </SheetContent>
            </Sheet>
        </>
    );
}
