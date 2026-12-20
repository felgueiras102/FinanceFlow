import { z } from 'zod'
import { amountField } from '@/lib/amount-field'
import { amountExample } from '@/lib/format'

/** O montante de um movimento (transação, transferência, recorrência): maior do que zero. */
export const movementAmount = (locale: string) =>
  amountField(locale, {
    invalid: `Valor inválido (ex.: ${amountExample(12.5, locale)})`,
    notPositive: 'O valor tem de ser maior do que zero',
  })

// As regras espelham as do backend (CreateTransactionInput e UpdateTransactionInput).
export const transactionSchema = (locale: string) =>
  z.object({
    type: z.enum(['INCOME', 'EXPENSE']),
    accountId: z.string().min(1, 'Escolhe uma conta'),
    categoryId: z.string().min(1, 'Escolhe uma categoria'),
    amount: movementAmount(locale),
    date: z.iso.date('Data inválida'),
    description: z.string().trim().max(255, 'A descrição é demasiado longa'),
    /** Só ao criar: cria também uma regra mensal a partir desta transação (#87). Não vai para a API. */
    repeatMonthly: z.boolean().optional(),
  })

export type TransactionValues = z.infer<ReturnType<typeof transactionSchema>>
