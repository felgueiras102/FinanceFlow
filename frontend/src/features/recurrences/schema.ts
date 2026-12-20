import { z } from 'zod'
import { movementAmount } from '@/features/transactions/schema'
import { apiAmount } from '@/lib/amount-field'
import { FREQUENCIES, usesDayOfMonth, type RecurrenceRule } from './types'

// As regras espelham as do backend (CreateRecurrenceRuleInput).
export const ruleSchema = (locale: string) =>
  z
    .object({
      type: z.enum(['INCOME', 'EXPENSE']),
      accountId: z.string().min(1, 'Escolhe uma conta'),
      categoryId: z.string().min(1, 'Escolhe uma categoria'),
      amount: movementAmount(locale),
      description: z
        .string()
        .trim()
        .min(1, 'Dá um nome à recorrência')
        .max(255, 'A descrição é demasiado longa'),
      frequency: z.enum(FREQUENCIES),
      // um campo vazio chega como NaN
      intervalCount: z
        .number('Mínimo 1')
        .int('Tem de ser um número inteiro')
        .min(1, 'Mínimo 1')
        .max(365, 'Máximo 365'),
      /** Vazio usa o dia do início. Só se valida quando está à vista (mensal e anual). */
      dayOfMonth: z.number().optional(),
      startDate: z.iso.date('Data inválida'),
      /** Vazio quer dizer sem fim. */
      endDate: z.iso.date('Data inválida').optional(),
    })
    .superRefine((v, ctx) => {
      const day = v.dayOfMonth
      if (usesDayOfMonth(v.frequency) && day !== undefined) {
        if (!Number.isInteger(day) || day < 1 || day > 31) {
          ctx.addIssue({ code: 'custom', path: ['dayOfMonth'], message: 'Entre 1 e 31' })
        }
      }
      if (v.endDate && v.endDate < v.startDate) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'Tem de ser igual ou posterior ao início',
        })
      }
    })

export type RuleFormValues = z.infer<ReturnType<typeof ruleSchema>>

/** O corpo de POST /recurrence-rules. Os números vão como números: a API rejeita "31". */
export type RulePayload = Pick<
  RecurrenceRule,
  'type' | 'accountId' | 'categoryId' | 'amount' | 'frequency' | 'startDate'
> & {
  description?: string
  intervalCount?: number
  dayOfMonth?: number
  endDate?: string
}

/** Só os campos que se podem mudar (PATCH). `endDate: null` tira o fim à regra. */
export type RuleChanges = Partial<
  Pick<RecurrenceRule, 'amount' | 'description' | 'categoryId'> & { endDate: string | null }
>

export const toPayload = (v: RuleFormValues, locale: string): RulePayload => ({
  type: v.type,
  accountId: v.accountId,
  categoryId: v.categoryId,
  amount: apiAmount(v.amount, locale),
  description: v.description,
  frequency: v.frequency,
  intervalCount: v.intervalCount,
  // um dia que ficou de quando a frequência era mensal daria 422 numa regra semanal
  ...(usesDayOfMonth(v.frequency) && v.dayOfMonth !== undefined && { dayOfMonth: v.dayOfMonth }),
  startDate: v.startDate,
  ...(v.endDate && { endDate: v.endDate }),
})

/** O que mudou em relação à regra guardada. */
export function toChanges(rule: RecurrenceRule, v: RuleFormValues, locale: string): RuleChanges {
  const changes: RuleChanges = {}
  const amount = apiAmount(v.amount, locale)
  if (Number(amount) !== Number(rule.amount)) changes.amount = amount
  if (v.description !== rule.description) changes.description = v.description
  if (v.categoryId !== rule.categoryId) changes.categoryId = v.categoryId
  const endDate = v.endDate ?? null
  if (endDate !== rule.endDate) changes.endDate = endDate
  return changes
}
