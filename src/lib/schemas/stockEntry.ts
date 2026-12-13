import { z } from "zod";
import { valorNaoNegativo, valorPositivo } from "./common";

const quantidade = (minimo: number, mensagem: string) =>
    z
        .number({ invalid_type_error: "Informe a quantidade." })
        .int("A quantidade precisa ser um número inteiro.")
        .min(minimo, mensagem)
        .max(99_999, "Quantidade alta demais.");

/** Entrada de mercadoria: produto novo no estoque. */
export const stockEntrySchema = z.object({
    brand_id: z.string().min(1, "Escolha a marca."),
    product_name: z.string().trim().min(2, "Digite o nome do produto.").max(160, "Nome longo demais."),
    quantity: quantidade(1, "A quantidade precisa ser pelo menos 1."),
    sale_price: valorPositivo("o preço de venda"),
    commission_percent: z
        .number({ invalid_type_error: "Informe a comissão." })
        .min(0, "A comissão não pode ser negativa.")
        .max(100, "A comissão vai até 100%."),
});

/** Edição de um item que já está no estoque. */
export const stockEditSchema = z.object({
    quantity: quantidade(0, "A quantidade não pode ser negativa."),
    cost_price: valorNaoNegativo("o custo"),
    sale_price: valorPositivo("o preço de venda"),
});

export type StockEditFormData = z.infer<typeof stockEditSchema>;
