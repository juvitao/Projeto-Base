import { z } from "zod";
import { dataPura, valorNaoNegativo, valorPositivo } from "./common";
import { formaDeReceber } from "./sale";

const cliente = z.string({ required_error: "Escolha a cliente.", invalid_type_error: "Escolha a cliente." }).uuid("Escolha a cliente.");

/** Fiado avulso (sem venda). Nasce em aberto; receber, adiar e cancelar passam pelas RPCs. */
export const receivableSchema = z.object({
    client_id: cliente,
    products: z.string().trim().max(500, "Texto longo demais.").nullable(),
    amount_due: valorPositivo("o valor devido"),
    due_date: dataPura("Informe o vencimento."),
    notes: z.string().trim().max(1000, "Observação longa demais.").nullable(),
});

export type ReceivableFormData = z.infer<typeof receivableSchema>;

/** Dívida antiga, de antes do sistema, que vira parcelas. */
export const legacyDebtSchema = z
    .object({
        client_id: cliente,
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

/** Recebimento de uma parcela: pode ser menor que o saldo (parcial), nunca maior. */
export const receivePaymentSchema = (saldo: number, hoje: string) =>
    z.object({
        amount: valorPositivo("o valor recebido").max(saldo, "O valor não pode passar do que falta nesta parcela."),
        payment_method: formaDeReceber,
        paid_on: dataPura("Informe o dia em que recebeu.").refine((dia) => dia <= hoje, "O dia do recebimento não pode estar no futuro."),
    });

export type ReceivePaymentData = z.infer<ReturnType<typeof receivePaymentSchema>>;

/** Adiamento: de 1 a 365 dias e o que foi combinado com a cliente. */
export const postponeSchema = z.object({
    days: z
        .number({ invalid_type_error: "Escolha para quando fica." })
        .int("Escolha para quando fica.")
        .min(1, "A nova data precisa ser depois de hoje e do vencimento atual.")
        .max(365, "Dá para adiar no máximo 365 dias."),
    reason: z.string().trim().min(3, "Escreva o que vocês combinaram.").max(200, "Texto longo demais: o limite é 200 letras."),
});

export type PostponeData = z.infer<typeof postponeSchema>;

/** Reparcelamento: o saldo em aberto vira parcelas mensais a partir da primeira data. */
export const reparcelSchema = (hoje: string) =>
    z.object({
        parcelas: z.number().int().min(1, "Escolha em quantas vezes.").max(24, "No máximo 24 vezes."),
        primeiro_vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data da primeira parcela.").refine((d) => d >= hoje, "A primeira parcela não pode ser antes de hoje."),
        reason: z.string().trim().min(3, "Escreva o que vocês combinaram.").max(200, "Texto longo demais: o limite é 200 letras."),
    });

export type ReparcelData = z.infer<ReturnType<typeof reparcelSchema>>;
