import { z } from "zod";
import { dataPura, valorPositivo } from "./common";

/** Lançamento manual do caixa (receita ou despesa). */
export const entrySchema = z.object({
    type: z.enum(["income", "expense"]),
    amount: valorPositivo("o valor"),
    category: z.string().min(1, "Escolha a categoria."),
    description: z.string().trim().max(500, "Descrição longa demais.").nullable(),
    payment_method: z.string().nullable(),
    card_fee_percent: z.number().min(0).max(100),
    entry_date: dataPura("Informe a data do lançamento."),
});

export type EntryFormData = z.infer<typeof entrySchema>;
