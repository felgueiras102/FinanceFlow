import { z } from 'zod'
import { amountField } from '@/lib/amount-field'
import { amountExample } from '@/lib/format'

// As regras espelham as do backend: categoria obrigatória e limite maior que zero.
export const budgetSchema = (locale: string) =>
  z.object({
    categoryId: z.string().min(1, 'Escolhe uma categoria.'),
    limit: amountField(locale, {
      invalid: `Valor inválido. Usa, por exemplo, ${amountExample(150, locale)}.`,
      notPositive: 'Escreve um valor maior que zero.',
      empty: 'Escreve um valor maior que zero.',
    }),
  })

export type BudgetValues = z.infer<ReturnType<typeof budgetSchema>>
