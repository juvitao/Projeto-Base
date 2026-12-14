import { z } from "zod";
import { dataPura, valorNaoNegativo, valorPositivo } from "./common";

/** Formas de receber dinheiro na hora (o fiado não entra: ele é a falta do dinheiro). */
export const FORMAS_DE_RECEBER = ["dinheiro", "pix", "debito", "credito"] as const;
export const formaDeReceber = z.enum(FORMAS_DE_RECEBER, { errorMap: () => ({ message: "Escolha como foi pago." }) });

const saleItemSchema = z.object({
    inventory_id: z.string().uuid().nullable(),
    name: z.string().trim().min(1, "Tem produto sem nome na venda."),
    quantity: z
        .number({ invalid_type_error: "Informe a quantidade de cada produto." })
        .int("A quantidade precisa ser um número inteiro.")
        .min(1, "A quantidade precisa ser pelo menos 1."),
    unit_price: valorPositivo("o valor de cada produto"),
    /** Quanto ela pagou em cada, só para produto fora do estoque. 0 = falta o custo. */
    cost_price: valorNaoNegativo("quanto você pagou em cada").optional(),
    needs_ordering: z.boolean(),
});

/**
 * Venda enviada para a RPC vora_criar_venda. O total não vai: o banco calcula.
 * A regra de verdade (estoque, dono, soma das parcelas) é conferida de novo lá.
 */
export const saleSchema = z
    .object({
        client_id: z.string({ required_error: "Escolha a cliente." }).uuid("Escolha a cliente."),
        // Data com hora e fuso; ver brazilDayToTimestamp
        sale_date: z.string().min(10, "Informe a data da venda."),
        payment_method: z.enum([...FORMAS_DE_RECEBER, "fiado"]),
        discount: valorNaoNegativo("o desconto"),
        items: z.array(saleItemSchema).min(1, "Adicione pelo menos um produto."),
        installments: z
            .array(
                z.object({
                    amount: valorPositivo("o valor de cada parcela"),
                    due_date: dataPura("Informe o vencimento de cada parcela."),
                }),
            )
            .max(24, "No máximo 24 parcelas."),
        down_payment: valorNaoNegativo("a entrada"),
        down_payment_method: formaDeReceber.nullable(),
        notes: z.string().trim().max(500, "Observação longa demais: o limite é 500 letras.").nullable(),
    })
    .superRefine((v, ctx) => {
        const emCentavos = (n: number) => Math.round(n * 100);
        const total = v.items.reduce((s, i) => s + emCentavos(i.quantity * i.unit_price), 0) - emCentavos(v.discount);
        if (total <= 0) {
            ctx.addIssue({ code: "custom", path: ["discount"], message: "O desconto não pode ser igual ou maior que a venda." });
            return;
        }
        if (v.payment_method !== "fiado") return;
        if (v.installments.length === 0) {
            ctx.addIssue({ code: "custom", path: ["installments"], message: "Informe a data da primeira parcela." });
            return;
        }
        if (emCentavos(v.down_payment) >= total) {
            ctx.addIssue({ code: "custom", path: ["down_payment"], message: "A entrada precisa ser menor que o total da venda." });
            return;
        }
        if (v.down_payment > 0 && !v.down_payment_method) {
            ctx.addIssue({ code: "custom", path: ["down_payment_method"], message: "Informe como a entrada foi paga." });
            return;
        }
        const parcelas = v.installments.reduce((s, p) => s + emCentavos(p.amount), 0);
        if (parcelas !== total - emCentavos(v.down_payment)) {
            ctx.addIssue({ code: "custom", path: ["installments"], message: "A entrada mais as parcelas precisam fechar com o total da venda." });
        }
    });

export type CreateSalePayload = z.infer<typeof saleSchema>;

/** Motivo do cancelamento da venda (o banco exige 3 letras ou mais). */
export const cancelSaleSchema = z.object({
    reason: z.string().trim().min(3, "Escreva o motivo do cancelamento.").max(200, "Motivo longo demais: o limite é 200 letras."),
    devolver_dinheiro: z.boolean(),
});

export const saleNotesSchema = z.string().trim().max(500, "Observação longa demais: o limite é 500 letras.");
