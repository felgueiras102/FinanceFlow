import { z } from 'zod'
import { parseAmount } from './format'

type Messages = {
  /** O texto não é um valor, ou é negativo quando não pode ser. */
  invalid: string
  /** É um valor, mas zero ou menos. Sem ela, o zero é aceite. */
  notPositive?: string
  /** O campo está vazio. Sem ela, vazio é `invalid`. */
  empty?: string
}

type Options = Messages & {
  /** Vazio quer dizer "sem valor" (ex.: o limite de crédito). */
  optional?: boolean
  /** O saldo inicial de uma conta pode ser negativo. */
  allowNegative?: boolean
}

/**
 * Um campo de valor escrito à maneira do locale (ver parseAmount). Dá no máximo um erro de cada
 * vez: um valor mal escrito não diz também que tem de ser maior do que zero.
 */
export function amountField(
  locale: string,
  { invalid, notPositive, empty, optional = false, allowNegative = false }: Options,
) {
  return z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      if (value === '') {
        if (optional) return
        ctx.addIssue({ code: 'custom', message: empty ?? invalid })
        return
      }
      const amount = parseAmount(value, locale)
      if (amount === null || (!allowNegative && amount.startsWith('-'))) {
        ctx.addIssue({ code: 'custom', message: invalid })
      } else if (notPositive && Number(amount) <= 0) {
        ctx.addIssue({ code: 'custom', message: notPositive })
      }
    })
}

/** O valor de um campo que já passou a validação, pronto para a API ("1234.56"). */
export const apiAmount = (value: string, locale: string) => {
  const amount = parseAmount(value, locale)
  if (amount === null) throw new Error(`Not an amount: "${value}"`)
  return amount
}
