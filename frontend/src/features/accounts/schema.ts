import { z } from 'zod'
import { amountField } from '@/lib/amount-field'
import { amountExample } from '@/lib/format'
import { ACCOUNT_TYPES } from './types'

/**
 * As regras espelham as do backend (CreateAccountInput e UpdateAccountInput). `today` (YYYY-MM-DD,
 * no fuso do utilizador) recusa datas de abertura no futuro.
 */
export const accountSchema = (locale: string, today?: string) =>
  z.object({
    name: z.string().trim().min(1, 'Dá um nome à conta.').max(100, 'O nome é demasiado longo.'),
    type: z.enum(ACCOUNT_TYPES),
    openingBalance: amountField(locale, {
      invalid: `Valor inválido. Usa, por exemplo, ${amountExample(1250, locale)}.`,
      allowNegative: true,
    }),
    /**
     * O dia a que o saldo inicial se refere (YYYY-MM-DD, do `<input type="date">`). Só na criação:
     * os movimentos anteriores a esta data são recusados pela API.
     */
    openingDate: z.iso
      .date('Escolhe a data de abertura.')
      // as datas ISO comparam-se como texto
      .refine((date) => !today || date <= today, 'A data de abertura não pode ser no futuro.'),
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

/**
 * Os valores com os campos que o tipo de conta não mostra vazios: um erro neles não se via, e o
 * botão não fazia nada. O formulário guarda o que foi escrito, para o caso de o tipo voltar atrás.
 */
export function blankHidden(values: AccountValues): AccountValues {
  const { type } = values
  const isCard = type === 'CREDIT_CARD'
  return {
    ...values,
    ...(!isCard && { creditLimit: '', cardLastDigits: '' }),
    ...(type !== 'CHECKING' && type !== 'SAVINGS' && { iban: '' }),
    ...(type === 'CASH' && { institution: '' }),
  }
}
