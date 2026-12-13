import { useRef, useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import { ListRow } from "@/components/shared/ListRow";
import { Download, Upload, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { BulkInventoryItem } from "@/hooks/useBulkInventory";

interface Props {
    onLoaded: (items: BulkInventoryItem[]) => void;
}

const CSV_HEADERS = ["marca", "produto", "categoria", "qty", "preco_venda", "comissao_pct", "validade_mm_aaaa"];

/**
 * Schema Zod por linha do CSV. Espelha a validacao do RPC bulk_add_to_inventory.
 * - z.coerce.* converte strings ("12", "59,90") em numeros automaticamente.
 * - Aceita virgula brasileira no preco (transform).
 */
const csvRowSchema = z.object({
    marca: z.string().trim().min(1, "falta a marca"),
    produto: z.string().trim().min(1, "falta o produto"),
    categoria: z.string().trim().optional().or(z.literal("")),
    qty: z.coerce.number().int("a quantidade precisa ser um número inteiro").positive("a quantidade precisa ser maior que zero"),
    preco_venda: z.preprocess(
        (val) => typeof val === "string" ? parseFloat(val.replace(",", ".")) : val,
        z.number().positive("o preço precisa ser maior que zero")
    ),
    comissao_pct: z.preprocess(
        (val) => typeof val === "string" && val ? parseFloat(val.replace(",", ".")) : val,
        z.number().min(0).max(100).default(30)
    ),
    validade_mm_aaaa: z.string().regex(/^(0[1-9]|1[0-2])\/\d{4}$/, "a validade é no formato MM/AAAA").optional().or(z.literal("")),
});

function downloadTemplate() {
    // Cabecalho + 1 linha de exemplo
    const csv = [
        CSV_HEADERS.join(","),
        "Natura,Desodorante Colonia Kaiak Masculino,Perfumaria,2,169.90,30,12/2027",
        "Boticario,Malbec 100ml,Perfumaria,1,199.90,25,",
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-entrada-estoque.csv";
    link.click();
    URL.revokeObjectURL(url);
}

export function CsvImportStep({ onLoaded }: Props) {
    const { toast } = useToast();
    const [errors, setErrors] = useState<string[]>([]);
    const [isParsing, setIsParsing] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const handleFile = (file: File) => {
        setErrors([]);
        setIsParsing(true);

        Papa.parse<Record<string, string>>(file, {
            header: true,
            skipEmptyLines: true,
            transformHeader: (h) => h.trim().toLowerCase(),
            complete: (result) => {
                setIsParsing(false);

                if (result.errors.length > 0) {
                    setErrors(result.errors.map((e) => `Linha ${e.row}: ${e.message}`));
                    return;
                }

                const missingHeaders = CSV_HEADERS.filter((h) => !result.meta.fields?.includes(h));
                // Os 4 obrigatorios para o RPC sao: marca, produto, qty, preco_venda
                const required = ["marca", "produto", "qty", "preco_venda"];
                const missingRequired = required.filter((h) => missingHeaders.includes(h));
                if (missingRequired.length > 0) {
                    setErrors([`Faltam colunas na planilha: ${missingRequired.join(", ")}. Use a planilha modelo.`]);
                    return;
                }

                const items: BulkInventoryItem[] = [];
                const rowErrors: string[] = [];

                result.data.forEach((row, i) => {
                    const parsed = csvRowSchema.safeParse(row);
                    if (!parsed.success) {
                        const msg = parsed.error.issues.map((iss) => iss.message).join("; ");
                        rowErrors.push(`Linha ${i + 2}: ${msg}`);
                        return;
                    }
                    const r = parsed.data;
                    const cost = Math.round((r.preco_venda - r.preco_venda * (r.comissao_pct / 100)) * 100) / 100;
                    items.push({
                        brand_name: r.marca,
                        product_name: r.produto,
                        category: r.categoria || undefined,
                        quantity: r.qty,
                        sale_price: r.preco_venda,
                        cost_price: cost,
                        expiration_date: r.validade_mm_aaaa || null,
                        _ui: { from: "csv" },
                    });
                });

                if (rowErrors.length > 0) {
                    setErrors(rowErrors);
                }
                if (items.length > 0) {
                    toast({ title: items.length === 1 ? "1 produto lido da planilha" : `${items.length} produtos lidos da planilha`, description: rowErrors.length > 0 ? `${rowErrors.length === 1 ? "1 linha ficou" : `${rowErrors.length} linhas ficaram`} de fora por erro.` : undefined });
                    onLoaded(items);
                } else {
                    toast({ title: "Nenhuma linha da planilha pôde ser lida", variant: "destructive" });
                }
            },
            error: (err) => {
                setIsParsing(false);
                setErrors([`Não consegui ler o arquivo: ${err.message}`]);
            },
        });
    };

    return (
        <>
            <ListRow
                leading={<Download aria-hidden />}
                title="Baixar a planilha modelo"
                subtitle="Preencha no Excel ou no Google Planilhas e salve como CSV"
                onClick={downloadTemplate}
            />
            <ListRow
                leading={<Upload aria-hidden />}
                title={isParsing ? "Lendo a planilha..." : "Enviar a planilha preenchida"}
                subtitle="Precisa ter marca, produto, quantidade e preço de venda"
                onClick={() => inputRef.current?.click()}
            />
            <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv"
                hidden
                aria-label="Planilha em CSV"
                disabled={isParsing}
                onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                    e.target.value = "";
                }}
            />
            {errors.length > 0 && (
                <div role="alert" className="space-y-1 px-4 py-3">
                    <p className="flex items-center gap-2 text-sm font-medium text-destructive-text">
                        <AlertCircle className="size-4 shrink-0" aria-hidden />
                        {errors.length === 1 ? "1 aviso da planilha" : `${errors.length} avisos da planilha`}
                    </p>
                    <ul className="max-h-32 list-inside list-disc space-y-0.5 overflow-y-auto text-sm text-muted-foreground">
                        {errors.slice(0, 50).map((e, i) => <li key={i}>{e}</li>)}
                        {errors.length > 50 && <li>e mais {errors.length - 50}</li>}
                    </ul>
                </div>
            )}
        </>
    );
}
