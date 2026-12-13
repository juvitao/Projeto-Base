import { HandCoins, Home, NotebookPen, Package, Settings, ShoppingBag, Store, Users, Wallet, type LucideIcon } from "lucide-react";

export interface ItemDeMenu {
    title: string;
    url: string;
    icon: LucideIcon;
}

/** Menu da loja, na ordem do dia da revendedora. */
export const ITENS_DA_LOJA: ItemDeMenu[] = [
    { title: "Início", url: "/", icon: Home },
    { title: "Vendas", url: "/sales", icon: ShoppingBag },
    { title: "Clientes", url: "/clients", icon: Users },
    { title: "Cobranças", url: "/receivables", icon: HandCoins },
    { title: "Estoque", url: "/stock", icon: Package },
    { title: "Loja", url: "/financial", icon: Store },
];

/** Dinheiro e lembretes da pessoa: grupo à parte, com ícone diferente do da loja. */
export const ITENS_PESSOAIS: ItemDeMenu[] = [
    { title: "Minhas contas", url: "/personal", icon: Wallet },
    { title: "Anotações", url: "/notes", icon: NotebookPen },
];

export const ITEM_CONFIGURACOES: ItemDeMenu = { title: "Configurações", url: "/settings", icon: Settings };

/** A rota do item é a tela aberta? O Início só casa com "/" exato. */
export function rotaAtiva(url: string, pathname: string): boolean {
    return url === "/" ? pathname === "/" : pathname === url || pathname.startsWith(`${url}/`);
}
