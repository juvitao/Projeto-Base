import { z } from "zod";
import { dataPura } from "./common";

/** Anotação pessoal: lembrete solto ("nota") ou tarefa que dá para marcar como feita ("afazer"). */
export const noteSchema = z.object({
    kind: z.enum(["nota", "afazer"]),
    content: z
        .string()
        .trim()
        .min(1, "Escreva alguma coisa antes de guardar.")
        .max(5000, "Texto longo demais. O limite é de 5.000 letras."),
    /** Para quando é a tarefa. Só vale em afazer. */
    due_on: dataPura("Informe uma data válida.").nullable(),
});

export type NoteFormData = z.infer<typeof noteSchema>;
