import { z } from "zod";

/** Cadastro de cliente (tela de clientes e cadastro rápido da venda). */
export const clientSchema = z.object({
    name: z.string().trim().min(2, "Informe o nome da cliente.").max(120, "Nome longo demais."),
    phone: z
        .string()
        .trim()
        .refine((v) => v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 13, "Informe o telefone com DDD."),
    email: z.union([z.literal(""), z.string().trim().email("E-mail inválido.")]),
    address: z.string().trim().max(300, "Endereço longo demais."),
});

export type ClientFormData = z.infer<typeof clientSchema>;
