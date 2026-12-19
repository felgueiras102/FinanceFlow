import { z } from 'zod'
import { toCents } from '@/features/transfers/types'
import type { CreateGoalBody, GoalChanges, SavingsGoal } from './types'

const AMOUNT = /^\d{1,15}([.,]\d{1,2})?$/

/** A API só aceita o ponto como separador decimal. */
export const toApiAmount = (value: string) => value.trim().replace(',', '.')

/** Um valor maior que zero, com vírgula ou ponto e até dois decimais. */
const amount = z
  .string()
  .trim()
  .min(1, 'Escreve um valor.')
  .regex(AMOUNT, 'Valor inválido. Usa, por exemplo, 150,00.')
  // um valor mal escrito já tem o seu erro: só um aviso de cada vez
  .refine(
    (value) => !AMOUNT.test(value) || Number(toApiAmount(value)) > 0,
    'Escreve um valor maior que zero.',
  )

// As regras espelham as do backend (CreateSavingsGoalInput e ContributeInput).
export const goalSchema = z.object({
  name: z.string().trim().min(1, 'Dá um nome ao objetivo.').max(100, 'O nome é demasiado longo.'),
  targetAmount: amount,
  /** Vazio quer dizer sem prazo. */
  targetDate: z.union([z.literal(''), z.iso.date('Data inválida.')]),
})

export type GoalValues = z.infer<typeof goalSchema>

export const contributionSchema = z.object({
  accountId: z.string().min(1, 'Escolhe uma conta.'),
  amount,
  date: z.iso.date('Data inválida.'),
  note: z.string().trim().max(255, 'A nota é demasiado longa.'),
})

export type ContributionValues = z.infer<typeof contributionSchema>

/** O valor do campo já validado, em cêntimos; null se ainda não é um valor válido. */
export function amountCents(value: string): number | null {
  const parsed = amount.safeParse(value)
  return parsed.success ? toCents(toApiAmount(parsed.data)) : null
}

export const toCreateBody = (v: GoalValues): CreateGoalBody => ({
  name: v.name,
  targetAmount: toApiAmount(v.targetAmount),
  ...(v.targetDate && { targetDate: v.targetDate }),
})

/** Só o que mudou em relação ao objetivo guardado. Apagar o prazo envia `targetDate: null`. */
export function toChanges(goal: SavingsGoal, v: GoalValues): GoalChanges {
  const changes: GoalChanges = {}
  if (v.name !== goal.name) changes.name = v.name
  const target = toApiAmount(v.targetAmount)
  if (toCents(target) !== toCents(goal.targetAmount)) changes.targetAmount = target
  const targetDate = v.targetDate || null
  if (targetDate !== goal.targetDate) changes.targetDate = targetDate
  return changes
}
