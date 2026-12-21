import { addDays } from '@/lib/format'
import { previewOccurrences } from './previewOccurrences'
import type { RecurrenceRule } from './types'

/**
 * O que as regras ativas vão criar nos próximos 30 dias, com sinal (receitas − despesas). Conta
 * a partir da próxima data de cada regra: o que já foi criado hoje não entra.
 */
export function next30Days(rules: RecurrenceRule[], today: string) {
  const end = addDays(today, 30)
  let cents = 0
  for (const rule of rules) {
    if (rule.status !== 'ACTIVE' || !rule.nextOccurrenceDate) continue
    const dates = previewOccurrences(rule, 400, rule.nextOccurrenceDate).filter((d) => d <= end)
    const each = Math.round(Number(rule.amount) * 100) * (rule.type === 'EXPENSE' ? -1 : 1)
    cents += each * dates.length
  }
  return cents / 100
}
