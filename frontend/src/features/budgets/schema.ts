import { z } from 'zod'

const AMOUNT = /^(\d{1,15}([.,]\d{1,2})?)?$/

/** A API só aceita o ponto como separador decimal. */
export const toApiAmount = (value: string) => value.trim().replace(',', '.')

// As regras espelham as do backend: categoria obrigatória e limite maior que zero.
export const budgetSchema = z.object({
  categoryId: z.string().min(1, 'Escolhe uma categoria.'),
  limit: z
    .string()
    .trim()
    .regex(AMOUNT, 'Valor inválido. Usa, por exemplo, 150,00.')
    // um valor mal escrito já tem o seu erro: só um aviso de cada vez
    .refine(
      (value) => !AMOUNT.test(value) || Number(toApiAmount(value)) > 0,
      'Escreve um valor maior que zero.',
    ),
})

export type BudgetValues = z.infer<typeof budgetSchema>
