import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SalesList } from "@/components/sales/SalesList";
import { SaleFormSheet } from "@/components/sales/SaleFormSheet";
import { useSales } from "@/hooks/useSales";
import { HeroNumber } from "@/components/shared/HeroNumber";
import { ListRow } from "@/components/shared/ListRow";
import { LoadError } from "@/components/shared/LoadError";
import { Page, PageGrid } from "@/components/shared/Page";
import { SectionCard } from "@/components/shared/SectionCard";
import { formatBRL } from "@/lib/financial-utils";
import { getTodayStringInBrazil, startOfMonth } from "@/lib/dateUtils";

const Sales = () => {
    const { sales, isLoading, error, refetch } = useSales();
    const [sheetOpen, setSheetOpen] = useState(false);

    // Venda cancelada não entra em nenhuma soma.
    const resumo = useMemo(() => {
        const hoje = getTodayStringInBrazil();
        const inicioDoMes = startOfMonth(hoje);
        const doMes = sales.filter((s) => s.status === "active" && s.sale_day >= inicioDoMes);
        const soma = (campo: "total_amount" | "received" | "open_balance", vendas = doMes) => vendas.reduce((total, s) => total + s[campo], 0);
        return {
            vendido: soma("total_amount"),
            quantidade: doMes.length,
            hoje: soma("total_amount", doMes.filter((s) => s.sale_day === hoje)),
            entrou: soma("received"),
            falta: soma("open_balance"),
        };
    }, [sales]);

    return (
        <Page
            title="Vendas"
            subtitle="Tudo o que você vendeu"
            action={<Button onClick={() => setSheetOpen(true)}><Plus /> Nova venda</Button>}
        >
            {error ? (
                <LoadError what="as vendas" message={error} onRetry={() => refetch()} />
            ) : (
                <>
                    <PageGrid>
                        <HeroNumber
                            label="Vendido este mês"
                            value={resumo.vendido}
                            support={resumo.quantidade === 1 ? "1 venda" : `${resumo.quantidade} vendas`}
                            data-testid="vendido-no-mes"
                        >
                            <ListRow title="Vendido hoje" value={formatBRL(resumo.hoje)} />
                        </HeroNumber>
                        <SectionCard title="Dinheiro das vendas do mês">
                            <ListRow title="Já entrou" subtitle="O que foi pago até agora" value={formatBRL(resumo.entrou)} />
                            <ListRow title="Falta receber" subtitle="Fiado que ainda não foi pago" value={formatBRL(resumo.falta)} />
                        </SectionCard>
                    </PageGrid>

                    <SalesList sales={sales} isLoading={isLoading} />
                </>
            )}

            <SaleFormSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
        </Page>
    );
};

export default Sales;
