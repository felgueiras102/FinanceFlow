import { z } from 'zod'
import { amountField } from '@/lib/amount-field'
import { amountExample } from '@/lib/format'
import { ACCOUNT_TYPES } from './types'

// As regras espelham as do backend (CreateAccountInput e UpdateAccountInput).
export const accountSchema = (locale: string) =>
  z.object({
    name: z.string().trim().min(1, 'Dá um nome à conta.').max(100, 'O nome é demasiado longo.'),
    type: z.enum(ACCOUNT_TYPES),
    openingBalance: amountField(locale, {
      invalid: `Valor inválido. Usa, por exemplo, ${amountExample(1250, locale)}.`,
      allowNegative: true,
    }),
    /** Vazio quer dizer sem limite. Só aparece nos cartões de crédito. */
    creditLimit: amountField(locale, {
      invalid: `Valor inválido. Usa, por exemplo, ${amountExample(1500, locale)}.`,
      notPositive: 'O limite tem de ser maior do que zero.',
      optional: true,
    }),
  })

export type AccountValues = z.infer<ReturnType<typeof accountSchema>>
