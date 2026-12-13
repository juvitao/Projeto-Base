import { z } from "zod";
import { dataPura, valorNaoNegativo, valorPositivo } from "./common";
import { formaDeReceber } from "./sale";
import { getTodayStringInBrazil } from "@/lib/dateUtils";

const quantidade = (minimo: number, mensagem: string) =>
    z
        .number({ required_error: "Informe a quantidade.", invalid_type_error: "Informe a quantidade." })
        .int("A quantidade precisa ser um número inteiro.")
        .min(minimo, mensagem)
        .max(99_999, "Quantidade alta demais.");

const minimo = quantidade(0, "O aviso de pouco estoque não pode ser negativo.");

/** Mês e ano da validade, no formato AAAA-MM. */
const mesDaValidade = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Escolha o mês e o ano da validade.");

/** O que toda entrada traz, seja de produto novo ou reposição de um que já está no estoque. */
const compra = {
    quantity: quantidade(1, "A quantidade precisa ser pelo menos 1."),
    unit_cost: valorPositivo("quanto você pagou em cada"),
    sale_price: valorPositivo("o preço de venda"),
    expires_month: mesDaValidade.nullable(),
    min_quantity: minimo.nullable(),
    entry_date: dataPura("Informe a data da compra."),
    registrar_despesa: z.boolean(),
    payment_method: formaDeReceber.nullable(),
};

type Compra = z.infer<z.ZodObject<typeof compra>>;

const regrasDaCompra = <T extends Compra>(schema: z.ZodType<T>) =>
    schema
        .refine((d) => d.entry_date <= getTodayStringInBrazil(), {
            message: "A data da compra não pode ser no futuro.",
            path: ["entry_date"],
        })
        .refine((d) => !d.registrar_despesa || d.payment_method !== null, {
            message: "Escolha como você pagou essa compra.",
            path: ["payment_method"],
        });

/** Entrada de produto escolhido na hora: marca e nome (o produto é achado ou cadastrado ao salvar). */
export const stockEntrySchema = regrasDaCompra(
    z.object({
        brand_id: z.string().min(1, "Escolha a marca."),
        product_name: z.string().trim().min(2, "Digite o nome do produto.").max(160, "Nome longo demais."),
        category: z.string().trim().max(80, "Categoria longa demais."),
        ...compra,
    }),
);

/** Reposição de um item que já está no estoque: o produto já é conhecido. */
export const stockRestockSchema = regrasDaCompra(
    z.object({ master_product_id: z.string().uuid("Produto inválido."), ...compra }),
);

export type StockEntryData = z.infer<typeof stockEntrySchema> | z.infer<typeof stockRestockSchema>;

/** Motivos de ajuste de quantidade. O texto do rótulo é o que fica gravado no histórico. */
export const MOTIVOS_DE_AJUSTE = [
    { value: "contagem", label: "Contei e estava diferente" },
    { value: "perda", label: "Perda ou quebra" },
    { value: "vencido", label: "Venceu" },
    { value: "uso_proprio", label: "Uso próprio ou presente" },
] as const;

/** Ajuste de quantidade na mão: sempre com motivo, vai para o histórico do produto. */
export const stockAdjustSchema = z
    .object({
        new_quantity: quantidade(0, "A quantidade não pode ser negativa."),
        motivo: z.enum(["contagem", "perda", "vencido", "uso_proprio"], {
            errorMap: () => ({ message: "Escolha o motivo do ajuste." }),
        }),
        detalhe: z.string().trim().max(200, "Detalhe longo demais: o limite é 200 letras."),
    })
    .transform((d) => {
        const rotulo = MOTIVOS_DE_AJUSTE.find((m) => m.value === d.motivo)?.label ?? d.motivo;
        return { new_quantity: d.new_quantity, reason: d.detalhe ? `${rotulo}: ${d.detalhe}` : rotulo };
    });

export type StockAdjustData = z.infer<typeof stockAdjustSchema>;

/** Edição direta de um item: preços, aviso de pouco estoque e validade. Quantidade não entra aqui. */
export const stockEditSchema = z.object({
    cost_price: valorNaoNegativo("o custo"),
    sale_price: valorPositivo("o preço de venda"),
    min_quantity: minimo,
    expires_on: dataPura("Validade inválida.").nullable(),
});

export type StockEditData = z.infer<typeof stockEditSchema>;
