import { z } from 'zod'
import { toCents } from '@/features/transfers/types'
import { amountField, apiAmount } from '@/lib/amount-field'
import { amountExample } from '@/lib/format'
import type { CreateGoalBody, GoalChanges, SavingsGoal } from './types'

/** Um valor maior que zero, escrito à maneira do locale. */
const amount = (locale: string) =>
  amountField(locale, {
    invalid: `Valor inválido. Usa, por exemplo, ${amountExample(150, locale)}.`,
    notPositive: 'Escreve um valor maior que zero.',
    empty: 'Escreve um valor.',
  })

// As regras espelham as do backend (CreateSavingsGoalInput e ContributeInput).
export const goalSchema = (locale: string) =>
  z.object({
    name: z.string().trim().min(1, 'Dá um nome ao objetivo.').max(100, 'O nome é demasiado longo.'),
    targetAmount: amount(locale),
    /** Vazio quer dizer sem prazo. */
    targetDate: z.union([z.literal(''), z.iso.date('Data inválida.')]),
  })

export type GoalValues = z.infer<ReturnType<typeof goalSchema>>

export const contributionSchema = (locale: string) =>
  z.object({
    accountId: z.string().min(1, 'Escolhe uma conta.'),
    amount: amount(locale),
    date: z.iso.date('Data inválida.'),
    note: z.string().trim().max(255, 'A nota é demasiado longa.'),
  })

export type ContributionValues = z.infer<ReturnType<typeof contributionSchema>>

/** O valor do campo em cêntimos; null se ainda não é um valor válido. */
export function amountCents(value: string, locale: string): number | null {
  const parsed = amount(locale).safeParse(value)
  return parsed.success ? toCents(apiAmount(parsed.data, locale)) : null
}

export const toCreateBody = (v: GoalValues, locale: string): CreateGoalBody => ({
  name: v.name,
  targetAmount: apiAmount(v.targetAmount, locale),
  ...(v.targetDate && { targetDate: v.targetDate }),
})

/** Só o que mudou em relação ao objetivo guardado. Apagar o prazo envia `targetDate: null`. */
export function toChanges(goal: SavingsGoal, v: GoalValues, locale: string): GoalChanges {
  const changes: GoalChanges = {}
  if (v.name !== goal.name) changes.name = v.name
  const target = apiAmount(v.targetAmount, locale)
  if (toCents(target) !== toCents(goal.targetAmount)) changes.targetAmount = target
  const targetDate = v.targetDate || null
  if (targetDate !== goal.targetDate) changes.targetDate = targetDate
  return changes
}
