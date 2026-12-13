import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { AppSidebar } from "@/components/AppSidebar";
import { BottomNav } from "@/components/BottomNav";
import { SaleFormSheet } from "@/components/sales/SaleFormSheet";
import { useReceivables } from "@/hooks/useReceivables";
import { situacaoDaConta, usePersonalBills } from "@/hooks/usePersonalBills";

/** Telas em duas colunas (Início e Loja) e a revisão da entrada em lote; as demais usam a coluna de leitura de 640 px. */
const TELAS_LARGAS = ["/", "/financial", "/stock/entrada-foto"];

/** Casca do app: menu lateral no computador, barra inferior no celular e uma margem lateral só. */
export function DashboardLayout({ children }: { children: React.ReactNode }) {
    const { pathname } = useLocation();
    const [saleOpen, setSaleOpen] = useState(false);
    const { receivables } = useReceivables();
    const { bills } = usePersonalBills();

    const atrasadas = useMemo(() => receivables.filter((p) => p.status === "pending" && p.is_overdue).length, [receivables]);
    const contaPessoalVencida = useMemo(() => bills.some((c) => situacaoDaConta(c) === "atrasada"), [bills]);
    const abrirVenda = () => setSaleOpen(true);

    return (
        <div className="min-h-dvh bg-background">
            <AppSidebar onNewSale={abrirVenda} atrasadas={atrasadas} />

            <main className="px-4 pb-28 pt-2 lg:ml-60 lg:px-8 lg:pb-10 lg:pt-4">
                <div className={cn("mx-auto", TELAS_LARGAS.includes(pathname) ? "max-w-[1040px]" : "max-w-[640px]")}>
                    {children}
                </div>
            </main>

            <BottomNav onNewSale={abrirVenda} atrasadas={atrasadas} contaPessoalVencida={contaPessoalVencida} />

            {/* Só existe enquanto aberta: fechada, não busca estoque à toa em toda tela */}
            {saleOpen && <SaleFormSheet open onClose={() => setSaleOpen(false)} />}
        </div>
    );
}
