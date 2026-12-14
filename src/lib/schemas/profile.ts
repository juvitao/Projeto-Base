import { z } from "zod";
import { valorNaoNegativo } from "./common";
import { normalizarTelefone } from "./client";

/** Configurações da revendedora, gravadas no perfil dela (vora_profiles). Campo vazio vai como nulo. */
export const profileSchema = z.object({
    business_name: z.string().trim().max(120, "Nome do negócio longo demais.").nullable(),
    phone: z
        .string()
        .trim()
        .refine((v) => v === "" || [10, 11].includes(normalizarTelefone(v).length), "Informe o telefone com DDD, ou deixe vazio.")
        .transform((v) => v || null),
    default_commission: z
        .number({ invalid_type_error: "Informe a comissão em número." })
        .min(0, "A comissão não pode ser negativa.")
        .max(100, "A comissão vai até 100%.")
        .nullable(),
    monthly_goal: valorNaoNegativo("a meta").nullable(),
    monthly_profit_goal: valorNaoNegativo("a meta de lucro").nullable(),
    charge_message_template: z.string().trim().max(1000, "Texto longo demais. O limite é de 1.000 letras.").nullable(),
});

export type ProfileFormData = z.infer<typeof profileSchema>;
