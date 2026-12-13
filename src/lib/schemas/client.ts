import { z } from "zod";

/**
 * Mesma limpeza que o banco faz em vora_normalizar_telefone: só dígitos, sem zero
 * à esquerda e sem o 55 do país. Serve para comparar telefones na prévia da importação;
 * quem decide se é repetido é o índice único do banco.
 */
export function normalizarTelefone(telefone: string | null | undefined): string {
    const digitos = (telefone ?? "").replace(/\D/g, "").replace(/^0+/, "");
    if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith("55")) return digitos.slice(2);
    return digitos;
}

/** Cadastro de cliente: formulário de criar e editar, e cada linha da importação. */
export const clientSchema = z.object({
    name: z.string().trim().min(2, "Informe o nome da cliente.").max(120, "Nome longo demais."),
    phone: z
        .string()
        .trim()
        .max(30, "Telefone longo demais.")
        .refine((v) => v === "" || [10, 11].includes(normalizarTelefone(v).length), "Informe o telefone com DDD, ou deixe vazio."),
    email: z.union([z.literal(""), z.string().trim().max(160, "E-mail longo demais.").email("E-mail inválido.")]),
    address: z.string().trim().max(300, "Endereço longo demais."),
    birth_date: z.union([
        z.literal(""),
        z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de aniversário inválida.")
            .refine((v) => {
                const data = new Date(`${v}T12:00:00`);
                return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === v && v >= "1900-01-01";
            }, "Data de aniversário inválida."),
    ]),
    notes: z.string().trim().max(2000, "Anotação longa demais."),
});

export type ClientFormData = z.infer<typeof clientSchema>;

export const CLIENTE_VAZIA: ClientFormData = { name: "", phone: "", email: "", address: "", birth_date: "", notes: "" };

