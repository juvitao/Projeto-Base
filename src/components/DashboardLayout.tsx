import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { AppSidebar } from "@/components/AppSidebar";
import { BottomNav } from "@/components/BottomNav";
import { SaleFormSheet } from "@/components/sales/SaleFormSheet";
import { useReceivables } from "@/hooks/useReceivables";
import { situacaoDaConta, usePersonalBills } from "@/hooks/usePersonalBills";

/** Telas em grade de duas colunas (até 1120 px). As demais usam uma coluna só, de 720 px. */
const TELAS_EM_GRADE = ["/", "/sales", "/receivables", "/financial", "/stock/entrada-foto", "/personal", "/notes", "/settings"];

/** Casca do app: menu lateral no computador, barra inferior no celular e a área de conteúdo com uma margem lateral só. */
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

            <main className="px-4 pb-24 pt-4 lg:ml-60 lg:px-8 lg:pb-8 lg:pt-6">
                <div className={cn("mx-auto", TELAS_EM_GRADE.includes(pathname) ? "max-w-[1120px]" : "max-w-[720px]")}>
                    {children}
                </div>
            </main>

            <BottomNav onNewSale={abrirVenda} atrasadas={atrasadas} contaPessoalVencida={contaPessoalVencida} />

            {/* Só existe enquanto aberta: fechada, não busca estoque à toa em toda tela */}
            {saleOpen && <SaleFormSheet open onClose={() => setSaleOpen(false)} />}
        </div>
    );
}
