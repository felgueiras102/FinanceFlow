import { z } from 'zod'
import { amountField } from '@/lib/amount-field'
import { amountExample } from '@/lib/format'

/** O montante: maior do que zero, escrito à maneira do locale. */
export const transferAmount = (locale: string) =>
  amountField(locale, {
    invalid: `Valor inválido (ex.: ${amountExample(250, locale)})`,
    notPositive: 'O valor tem de ser maior do que zero',
  })

// As regras espelham as do backend (CreateTransferInput e UpdateTransferInput).
export const transferSchema = (locale: string) =>
  z
    .object({
      fromAccountId: z.string().min(1, 'Escolhe a conta de origem'),
      toAccountId: z.string().min(1, 'Escolhe a conta de destino'),
      amount: transferAmount(locale),
      date: z.iso.date('Data inválida'),
      description: z.string().trim().max(255, 'A descrição é demasiado longa'),
    })
    .refine((v) => !v.fromAccountId || v.fromAccountId !== v.toAccountId, {
      path: ['toAccountId'],
      message: 'Escolhe outra conta',
    })

export type TransferValues = z.infer<ReturnType<typeof transferSchema>>
