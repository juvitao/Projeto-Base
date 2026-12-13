import { z } from "zod";
import { valorNaoNegativo, valorPositivo } from "./common";

const saleItemSchema = z.object({
    product_id: z.string().uuid().nullable(),
    inventory_id: z.string().uuid().nullable(),
    name: z.string().trim().min(1, "Tem produto sem nome na venda."),
    quantity: z
        .number({ invalid_type_error: "Informe a quantidade de cada produto." })
        .int("A quantidade precisa ser um número inteiro.")
        .min(1, "A quantidade precisa ser pelo menos 1."),
    unit_price: valorPositivo("o valor de cada produto"),
    needs_ordering: z.boolean(),
});

/** Venda enviada para a RPC. A regra de verdade (estoque, dono, totais) é conferida no banco. */
export const saleSchema = z
    .object({
        client_id: z.string({ required_error: "Escolha a cliente." }).uuid("Escolha a cliente."),
        // Data com hora e fuso; ver brazilDayToTimestamp
        sale_date: z.string().min(10, "Informe a data da venda."),
        payment_method: z.enum(["dinheiro", "pix", "debito", "credito", "fiado"]),
        discount: valorNaoNegativo("o desconto"),
        total_amount: valorPositivo("o total da venda"),
        installments: z.number().int().min(1, "Precisa de pelo menos 1 parcela.").max(24, "No máximo 24 parcelas."),
        first_installment_date: z.string(),
        items: z.array(saleItemSchema).min(1, "Adicione pelo menos um produto."),
        receivables: z.array(
            z.object({
                amount_due: valorPositivo("o valor de cada parcela"),
                due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe o vencimento de cada parcela."),
            })
        ),
    })
    .refine((v) => v.payment_method !== "fiado" || v.receivables.length > 0, {
        message: "Informe a data da primeira parcela.",
        path: ["receivables"],
    });

export type CreateSalePayload = z.infer<typeof saleSchema>;
