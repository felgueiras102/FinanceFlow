import { z } from 'zod'
import { ACCOUNT_TYPES } from './types'

const LIMIT = /^(\d{1,15}([.,]\d{1,2})?)?$/

// As regras espelham as do backend (CreateAccountInput e UpdateAccountInput).
export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Dá um nome à conta.').max(100, 'O nome é demasiado longo.'),
  type: z.enum(ACCOUNT_TYPES),
  openingBalance: z
    .string()
    .trim()
    .regex(/^-?\d{1,15}([.,]\d{1,2})?$/, 'Valor inválido. Usa, por exemplo, 1250,00.'),
  /** Vazio quer dizer sem limite. Só aparece nos cartões de crédito. */
  creditLimit: z
    .string()
    .trim()
    .regex(LIMIT, 'Valor inválido. Usa, por exemplo, 1500,00.')
    // um valor mal escrito já tem o seu erro: só um aviso de cada vez
    .refine(
      (value) => value === '' || !LIMIT.test(value) || Number(toApiAmount(value)) > 0,
      'O limite tem de ser maior do que zero.',
    ),
})

export type AccountValues = z.infer<typeof accountSchema>

/** A API só aceita o ponto como separador decimal. */
export const toApiAmount = (value: string) => value.replace(',', '.')
