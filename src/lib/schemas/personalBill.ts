import { z } from "zod";
import { dataPura, valorPositivo } from "./common";
import { getTodayStringInBrazil } from "@/lib/dateUtils";

/** Categorias aceitas pelo banco para conta pessoal, com o nome que aparece na tela. */
export const CATEGORIAS_DE_CONTA = [
    { value: "moradia", label: "Moradia" },
    { value: "luz", label: "Luz" },
    { value: "agua", label: "Água" },
    { value: "internet_celular", label: "Internet e celular" },
    { value: "cartao", label: "Cartão" },
    { value: "boleto", label: "Boleto" },
    { value: "transporte", label: "Transporte" },
    { value: "saude", label: "Saúde" },
    { value: "educacao", label: "Educação" },
    { value: "mercado", label: "Mercado" },
    { value: "outros", label: "Outros" },
] as const;

const VALORES_DE_CATEGORIA = CATEGORIAS_DE_CONTA.map((c) => c.value) as [
    (typeof CATEGORIAS_DE_CONTA)[number]["value"],
    ...(typeof CATEGORIAS_DE_CONTA)[number]["value"][],
];

/** Conta pessoal (luz, cartão, aluguel). Nada daqui entra no caixa da loja. */
export const personalBillSchema = z.object({
    description: z
        .string()
        .trim()
        .min(1, "Diga o que é a conta.")
        .max(200, "Nome longo demais. O limite é de 200 letras."),
    amount: valorPositivo("o valor"),
    due_date: dataPura("Informe o vencimento."),
    category: z.enum(VALORES_DE_CATEGORIA),
    recurrence: z.enum(["nenhuma", "mensal"]),
    notes: z.string().trim().max(1000, "Observação longa demais.").nullable(),
});

export type PersonalBillFormData = z.infer<typeof personalBillSchema>;

/** Dia em que a conta foi paga: nunca no futuro. */
export const billPaymentSchema = z.object({
    paid_on: dataPura("Informe o dia do pagamento.").refine(
        (dia) => dia <= getTodayStringInBrazil(),
        "O dia do pagamento não pode ser no futuro.",
    ),
});
