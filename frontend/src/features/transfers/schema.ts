import { z } from 'zod'
import { toApiAmount } from '@/features/accounts/schema'

// As regras espelham as do backend (CreateTransferInput e UpdateTransferInput).
export const transferSchema = z
  .object({
    fromAccountId: z.string().min(1, 'Escolhe a conta de origem'),
    toAccountId: z.string().min(1, 'Escolhe a conta de destino'),
    amount: z
      .string()
      .trim()
      .regex(/^\d{1,15}([.,]\d{1,2})?$/, 'Valor inválido (ex.: 250,00)')
      .refine((v) => Number(toApiAmount(v)) > 0, 'O valor tem de ser maior do que zero'),
    date: z.iso.date('Data inválida'),
    description: z.string().trim().max(255, 'A descrição é demasiado longa'),
  })
  .refine((v) => !v.fromAccountId || v.fromAccountId !== v.toAccountId, {
    path: ['toAccountId'],
    message: 'Escolhe outra conta',
  })

export type TransferValues = z.infer<typeof transferSchema>
