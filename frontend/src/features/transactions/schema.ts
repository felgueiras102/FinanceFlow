import { z } from 'zod'
import { toApiAmount } from '@/features/accounts/schema'

// As regras espelham as do backend (CreateTransactionInput e UpdateTransactionInput).
export const transactionSchema = z.object({
  type: z.enum(['INCOME', 'EXPENSE']),
  accountId: z.string().min(1, 'Escolhe uma conta'),
  categoryId: z.string().min(1, 'Escolhe uma categoria'),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,15}([.,]\d{1,2})?$/, 'Valor inválido (ex.: 12,50)')
    .refine((v) => Number(toApiAmount(v)) > 0, 'O valor tem de ser maior do que zero'),
  date: z.iso.date('Data inválida'),
  description: z.string().trim().max(255, 'A descrição é demasiado longa'),
  /** Só ao criar: cria também uma regra mensal a partir desta transação (#87). Não vai para a API. */
  repeatMonthly: z.boolean().optional(),
})

export type TransactionValues = z.infer<typeof transactionSchema>
