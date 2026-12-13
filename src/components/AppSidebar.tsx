import { Link, useLocation } from "react-router-dom";
import { LogOut, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { VoraLogo } from "@/components/VoraLogo";
import { ThemeSwitch } from "@/components/shared/ThemeSwitch";
import { useAuth } from "@/contexts/AuthContext";
import { ITEM_CONFIGURACOES, ITENS_DA_LOJA, ITENS_PESSOAIS, rotaAtiva, type ItemDeMenu } from "@/components/navItems";

interface Props {
    onNewSale: () => void;
    /** Parcelas atrasadas, para o contador ao lado de Cobranças. */
    atrasadas: number;
}

/** Menu lateral do computador: 240 px fixos, sempre aberto e sempre com nome. */
export function AppSidebar({ onNewSale, atrasadas }: Props) {
    const { pathname } = useLocation();
    const { profile, user, signOut } = useAuth();

    const item = ({ title, url, icon: Icone }: ItemDeMenu, contador = 0) => {
        const ativo = rotaAtiva(url, pathname);
        return (
            <Link
                key={url}
                to={url}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                    "flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    ativo ? "bg-primary-soft text-primary-soft-foreground" : "text-sidebar-foreground hover:bg-muted active:bg-border",
                )}
            >
                <Icone className="size-5 shrink-0" aria-hidden />
                <span className="flex-1 truncate">{title}</span>
                {contador > 0 && (
                    <span className="grid h-6 min-w-6 place-items-center rounded-full bg-destructive px-1.5 text-caption font-medium text-destructive-foreground tabular-nums" aria-label={`${contador} atrasadas`}>
                        {contador}
                    </span>
                )}
            </Link>
        );
    };

    return (
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
            <div className="space-y-4 p-4">
                <VoraLogo size="sm" />
                <Button className="w-full" onClick={onNewSale}>
                    <Plus /> Nova venda
                </Button>
            </div>

            <nav aria-label="Menu principal" className="flex-1 space-y-1 overflow-y-auto px-3">
                {ITENS_DA_LOJA.map((i) => item(i, i.url === "/receivables" ? atrasadas : 0))}
                <p className="border-t border-sidebar-border px-3 pb-1 pt-4 text-caption font-medium text-muted-foreground !mt-3">Pessoal</p>
                {ITENS_PESSOAIS.map((i) => item(i))}
            </nav>

            <div className="space-y-1 border-t border-sidebar-border p-3 text-sm">
                {item(ITEM_CONFIGURACOES)}
                <div className="px-3">
                    <p className="truncate py-2 text-sm text-muted-foreground" title={user?.email ?? undefined}>
                        {profile?.business_name || user?.email}
                    </p>
                    <ThemeSwitch id="modo-escuro-menu" />
                </div>
                <button
                    type="button"
                    onClick={() => signOut()}
                    className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-muted active:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <LogOut className="size-5" aria-hidden /> Sair
                </button>
            </div>
        </aside>
    );
}
