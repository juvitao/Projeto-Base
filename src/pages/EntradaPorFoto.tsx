import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Keyboard } from "lucide-react";
import { Page, PageGrid } from "@/components/shared/Page";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import { PhotoCaptureStep } from "@/components/stock/PhotoCaptureStep";
import { CsvImportStep } from "@/components/stock/CsvImportStep";
import { BulkInventoryReview } from "@/components/stock/BulkInventoryReview";
import { useBulkInventory, type BulkInventoryItem } from "@/hooks/useBulkInventory";

/** Entrada em lote: primeiro ela escolhe de onde vêm os produtos (foto, planilha ou digitando), depois confere a lista. */
const EntradaPorFoto = () => {
    const navigate = useNavigate();
    const { analyzePhoto, commitBulk, isAnalyzing, isCommitting } = useBulkInventory();
    // Lista em conferência; null enquanto ela ainda escolhe de onde vêm os produtos
    const [items, setItems] = useState<BulkInventoryItem[] | null>(null);

    const handleAnalyze = async (file: File) => {
        try {
            const detected = await analyzePhoto(file);
            // Sem produto lido, o aviso já apareceu e ela continua na escolha
            if (detected.length > 0) setItems(detected);
        } catch {
            // O aviso já foi mostrado por quem leu a foto
        }
    };

    const handleConfirm = async (toCommit: BulkInventoryItem[], registrarDespesa: boolean) => {
        const count = await commitBulk(toCommit, registrarDespesa);
        if (count > 0) navigate("/stock");
    };

    if (items) {
        return (
            <BulkInventoryReview
                initialItems={items}
                onCancel={() => setItems(null)}
                onConfirm={handleConfirm}
                isCommitting={isCommitting}
            />
        );
    }

    return (
        <Page title="Entrada em lote" subtitle="Vários produtos de uma vez. Você confere tudo antes de guardar." backTo="/stock">
            <PageGrid>
                <PhotoCaptureStep isAnalyzing={isAnalyzing} onAnalyze={handleAnalyze} />
                <SectionCard title="Sem foto">
                    <CsvImportStep onLoaded={setItems} />
                    <ListRow
                        leading={<Keyboard aria-hidden />}
                        title="Digitar um por um"
                        subtitle="Comece com um produto e acrescente os outros"
                        onClick={() => setItems([{ brand_name: "", product_name: "", quantity: 1, sale_price: 0, cost_price: 0, _ui: { from: "manual" } }])}
                    />
                </SectionCard>
            </PageGrid>
        </Page>
    );
};

export default EntradaPorFoto;
