import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Plus } from "lucide-react";
import { SalesTable } from "@/components/sales/SalesTable";
import { SaleFormSheet } from "@/components/sales/SaleFormSheet";
import { useSales } from "@/hooks/useSales";
import { LoadError } from "@/components/shared/LoadError";
import { formatBRL } from "@/lib/financial-utils";
import { getTodayStringInBrazil, startOfMonth } from "@/lib/dateUtils";

const Sales = () => {
    const { sales, isLoading, error, refetch } = useSales();
    const [sheetOpen, setSheetOpen] = useState(false);
    const [showCancelled, setShowCancelled] = useState(false);

    // Venda cancelada não entra em nenhuma soma. Lucro e margem vêm calculados do banco, por venda.
    const resumo = useMemo(() => {
        const ativas = sales.filter((s) => s.status === "active");
        const inicioDoMes = startOfMonth(getTodayStringInBrazil());
        const doMes = ativas.filter((s) => s.sale_day >= inicioDoMes);
        const vendido = doMes.reduce((soma, s) => soma + s.total_amount, 0);
        const lucro = doMes.reduce((soma, s) => soma + s.profit, 0);
        return {
            vendido,
            lucro,
            quantidade: doMes.length,
            margem: vendido > 0 ? (lucro / vendido) * 100 : null,
            semCusto: doMes.some((s) => s.items_without_cost > 0),
            noFiado: ativas.reduce((soma, s) => soma + s.open_balance, 0),
            canceladas: sales.length - ativas.length,
        };
    }, [sales]);

    const visiveis = showCancelled ? sales : sales.filter((s) => s.status === "active");

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight uppercase">Vendas</h1>
                    <p className="text-sm text-muted-foreground">Registre e acompanhe suas vendas</p>
                </div>
                <Button onClick={() => setSheetOpen(true)} className="gap-1.5 active:scale-95 transition-transform">
                    <Plus className="h-4 w-4" /> Nova venda
                </Button>
            </div>

            {error ? (
                <LoadError what="as vendas" message={error} onRetry={() => refetch()} />
            ) : (
                <>
                    <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                        <Card rotulo="Vendido no mês" valor={formatBRL(resumo.vendido)} detalhe={resumo.quantidade === 1 ? "1 venda" : `${resumo.quantidade} vendas`} />
                        <Card rotulo="Lucro no mês" valor={formatBRL(resumo.lucro)} detalhe={resumo.semCusto ? "Tem item sem custo informado" : "Vendido menos custo e taxas"} />
                        <Card
                            rotulo="Margem média"
                            valor={resumo.margem == null ? "Sem vendas" : `${resumo.margem.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`}
                            detalhe="Lucro sobre o vendido no mês"
                        />
                        <Card rotulo="No fiado" valor={formatBRL(resumo.noFiado)} detalhe="Ainda a receber das vendas" />
                    </div>

                    {resumo.canceladas > 0 && (
                        <div className="flex items-center gap-2">
                            <Switch id="mostrar-canceladas" checked={showCancelled} onCheckedChange={setShowCancelled} />
                            <Label htmlFor="mostrar-canceladas" className="text-sm cursor-pointer">
                                Mostrar canceladas ({resumo.canceladas})
                            </Label>
                        </div>
                    )}

                    <SalesTable sales={visiveis} isLoading={isLoading} />
                </>
            )}

            <SaleFormSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
        </div>
    );
};

function Card({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe: string }) {
    return (
        <div className="rounded-xl border p-4">
            <p className="text-xs text-muted-foreground">{rotulo}</p>
            <p className="text-2xl font-bold tabular-nums">{valor}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{detalhe}</p>
        </div>
    );
}

export default Sales;
