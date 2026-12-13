import { z } from "zod";
import { dataPura, valorNaoNegativo, valorPositivo } from "./common";

/** Fiado avulso (sem venda), criado ou editado na aba de recebíveis. */
export const receivableSchema = z.object({
    client_name: z.string().trim().min(2, "Informe o nome da cliente.").max(120, "Nome longo demais."),
    products: z.string().trim().max(500, "Texto longo demais.").nullable(),
    amount_due: valorPositivo("o valor devido"),
    due_date: dataPura("Informe o vencimento."),
    status: z.enum(["pending", "paid", "overdue"]),
    notes: z.string().trim().max(1000, "Observação longa demais.").nullable(),
});

export type ReceivableFormData = z.infer<typeof receivableSchema>;

/** Dívida antiga, de antes do sistema, que vira parcelas. */
export const legacyDebtSchema = z
    .object({
        client_name: z.string().trim().min(2, "Informe o nome da cliente.").max(120, "Nome longo demais."),
        products: z.string().trim().max(500, "Texto longo demais.").nullable(),
        total_debt: valorPositivo("o valor total da dívida"),
        already_paid: valorNaoNegativo("o valor já pago"),
        installments: z
            .number({ invalid_type_error: "Informe o número de parcelas." })
            .int("O número de parcelas precisa ser inteiro.")
            .min(1, "Precisa de pelo menos 1 parcela.")
            .max(48, "No máximo 48 parcelas."),
        next_due_date: dataPura("Informe o próximo vencimento."),
        notes: z.string().trim().max(1000, "Observação longa demais.").nullable(),
    })
    .refine((d) => d.already_paid < d.total_debt, {
        message: "O valor já pago precisa ser menor que o total da dívida.",
        path: ["already_paid"],
    });

export type LegacyDebtFormData = z.infer<typeof legacyDebtSchema>;
