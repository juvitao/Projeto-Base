import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Plus } from "lucide-react";
import { SalesList } from "@/components/sales/SalesList";
import { SaleFormSheet } from "@/components/sales/SaleFormSheet";
import { useSales } from "@/hooks/useSales";
import { HeroNumber } from "@/components/shared/HeroNumber";
import { LoadError } from "@/components/shared/LoadError";
import { getTodayStringInBrazil, startOfMonth } from "@/lib/dateUtils";

const Sales = () => {
    const { sales, isLoading, error, refetch } = useSales();
    const [sheetOpen, setSheetOpen] = useState(false);
    const [showCancelled, setShowCancelled] = useState(false);

    // Venda cancelada não entra na soma do mês.
    const resumo = useMemo(() => {
        const ativas = sales.filter((s) => s.status === "active");
        const inicioDoMes = startOfMonth(getTodayStringInBrazil());
        const doMes = ativas.filter((s) => s.sale_day >= inicioDoMes);
        const vendido = doMes.reduce((soma, s) => soma + s.total_amount, 0);
        return {
            vendido,
            quantidade: doMes.length,
            canceladas: sales.length - ativas.length,
        };
    }, [sales]);

    const visiveis = showCancelled ? sales : sales.filter((s) => s.status === "active");

    return (
        <div className="space-y-6">
            <div className="flex min-h-14 flex-wrap items-center justify-between gap-3">
                <h1 className="text-title">Vendas</h1>
                <Button onClick={() => setSheetOpen(true)}>
                    <Plus /> Nova venda
                </Button>
            </div>

            {error ? (
                <LoadError what="as vendas" message={error} onRetry={() => refetch()} />
            ) : (
                <>
                    <HeroNumber
                        label="Vendido este mês"
                        value={resumo.vendido}
                        support={resumo.quantidade === 1 ? "1 venda" : `${resumo.quantidade} vendas`}
                        data-testid="vendido-no-mes"
                    />

                    {resumo.canceladas > 0 && (
                        <div className="flex items-center gap-2">
                            <Switch id="mostrar-canceladas" checked={showCancelled} onCheckedChange={setShowCancelled} />
                            <Label htmlFor="mostrar-canceladas" className="text-sm cursor-pointer">
                                Mostrar canceladas ({resumo.canceladas})
                            </Label>
                        </div>
                    )}

                    <SalesList
                        sales={visiveis}
                        isLoading={isLoading}
                        emptyAction={<Button onClick={() => setSheetOpen(true)}><Plus /> Nova venda</Button>}
                    />
                </>
            )}

            <SaleFormSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
        </div>
    );
};


export default Sales;
