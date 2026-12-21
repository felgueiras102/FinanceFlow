import { money } from '@/lib/format'
import type { RecurrenceRule } from './types'

type RuleShape = Pick<RecurrenceRule, 'frequency' | 'intervalCount' | 'dayOfMonth' | 'startDate'>

/** Os nomes que se dizem, em vez de "A cada 3 meses". */
const MONTHLY_NAMES: Record<number, string> = { 1: 'Mensal', 3: 'Trimestral', 6: 'Semestral' }

/** "Mensal · dia 31", "A cada 2 meses · dia 15", "Semanal", "Anual · 29/02". */
export function describeRule(r: RuleShape): string {
  const n = r.intervalCount
  // sem dia escolhido, a API usa o dia do início
  const day = r.dayOfMonth ?? Number(r.startDate.slice(8, 10))
  switch (r.frequency) {
    case 'DAILY':
      return n > 1 ? `A cada ${n} dias` : 'Diária'
    case 'WEEKLY':
      return n > 1 ? `A cada ${n} semanas` : 'Semanal'
    case 'MONTHLY':
      return `${MONTHLY_NAMES[n] ?? `A cada ${n} meses`} · dia ${day}`
    case 'YEARLY':
      return `${n > 1 ? `A cada ${n} anos` : 'Anual'} · ${String(day).padStart(2, '0')}/${r.startDate.slice(5, 7)}`
  }
}

/** "+ 1 450,00 €" ou "− 34,90 €": o sinal vem do tipo, o montante é sempre positivo. */
export function signedRuleAmount(rule: RecurrenceRule, locale: string) {
  const value = rule.type === 'EXPENSE' ? `-${rule.amount}` : rule.amount
  return `${rule.type === 'INCOME' ? '+ ' : ''}${money(value, locale, rule.currency)}`
}
