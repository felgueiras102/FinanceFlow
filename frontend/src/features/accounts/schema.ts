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
    /** Opcionais, só para identificar a conta. O backend confirma o IBAN (dígitos de controlo). */
    institution: z.string().trim().max(60, 'O nome é demasiado longo.'),
    iban: z
      .string()
      .transform((value) => value.replace(/\s+/g, '').toUpperCase())
      .refine((value) => value === '' || /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(value), {
        message: 'IBAN inválido. Usa, por exemplo, PT50 0002 0123 1234 5678 9015 4.',
      }),
    cardLastDigits: z
      .string()
      .trim()
      .refine((value) => /^(\d{4})?$/.test(value), {
        message: 'Escreve só os 4 últimos dígitos do cartão.',
      }),
  })

export type AccountValues = z.input<ReturnType<typeof accountSchema>>
