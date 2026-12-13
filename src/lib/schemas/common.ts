import { z } from "zod";

/** Valor em dinheiro obrigatório e maior que zero, com no máximo duas casas. */
export const valorPositivo = (campo = "o valor") =>
    z
        .number({ required_error: `Informe ${campo}.`, invalid_type_error: `Informe ${campo}.` })
        .positive(`${campo.charAt(0).toUpperCase()}${campo.slice(1)} precisa ser maior que zero.`)
        .max(9_999_999.99, "Valor alto demais.")
        .multipleOf(0.01, "Use no máximo duas casas depois da vírgula.");

/** Valor em dinheiro que pode ser zero (desconto, entrada, custo), nunca negativo. */
export const valorNaoNegativo = (campo = "o valor") =>
    z
        .number({ required_error: `Informe ${campo}.`, invalid_type_error: `Informe ${campo}.` })
        .min(0, `${campo.charAt(0).toUpperCase()}${campo.slice(1)} não pode ser negativo.`)
        .max(9_999_999.99, "Valor alto demais.")
        .multipleOf(0.01, "Use no máximo duas casas depois da vírgula.");

/** Data pura AAAA-MM-DD, como o campo de data do navegador entrega. */
export const dataPura = (mensagem = "Informe a data.") =>
    z.string({ required_error: mensagem }).regex(/^\d{4}-\d{2}-\d{2}$/, mensagem);

/** Primeira mensagem de erro de uma validação, para mostrar no formulário. */
export function primeiraMensagem(erro: z.ZodError): string {
    return erro.issues[0]?.message ?? "Confira os campos e tente de novo.";
}
