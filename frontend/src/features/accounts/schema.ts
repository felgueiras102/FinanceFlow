import { z } from 'zod'
import { ACCOUNT_TYPES } from './types'

// As regras espelham as do backend (CreateAccountInput e UpdateAccountInput).
export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Indica um nome.').max(100, 'O nome é demasiado longo.'),
  type: z.enum(ACCOUNT_TYPES),
  openingBalance: z
    .string()
    .trim()
    .regex(/^-?\d{1,15}([.,]\d{1,2})?$/, 'Valor inválido. Usa, por exemplo, 1250,00.'),
  openingDate: z.iso.date('Data inválida.'),
})

export type AccountValues = z.infer<typeof accountSchema>

/** A API só aceita o ponto como separador decimal. */
export const toApiAmount = (value: string) => value.replace(',', '.')
