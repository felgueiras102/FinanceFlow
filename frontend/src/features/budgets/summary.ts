import type { Category } from '@/features/categories/tree'
import { fromCents, toCents } from '@/features/transfers/types'
import { budgetStatus, WARNING_PERCENT } from './budgetStatus'
import type { Budget } from './types'

/**
 * Totais do mês, somados em cêntimos inteiros. Com orçamento numa categoria e numa subcategoria
 * dela, conta só o da mãe: o gasto da mãe já inclui o da filha.
 */
export function budgetTotals(budgets: Budget[], categories: Category[]) {
  const budgeted = new Set(budgets.map((b) => b.categoryId))
  const parentOf = new Map(categories.map((c) => [c.id, c.parentId]))
  const counted = budgets.filter((b) => {
    const parent = parentOf.get(b.categoryId)
    return !parent || !budgeted.has(parent)
  })
  const limit = counted.reduce((sum, b) => sum + toCents(b.limit), 0)
  const spent = counted.reduce((sum, b) => sum + toCents(b.spent), 0)
  return {
    limit: fromCents(limit),
    spent: fromCents(spent),
    available: fromCents(limit - spent),
    /** Do total orçamentado, quanto já foi gasto. Arredondado para baixo, como a API. */
    percent: limit > 0 ? Math.floor((spent * 100) / limit) : 0,
  }
}

/** Por % usado, a maior primeiro. Com a mesma %, fica a ordem da API (por nome). */
export const byPercentDesc = (budgets: Budget[]) =>
  budgets.toSorted((a, b) => b.percent - a.percent)

const list = (items: string[]) =>
  new Intl.ListFormat('pt-PT', { style: 'long', type: 'conjunction' }).format(items)

/**
 * "Transportes já passou o limite e Restauração está nos 92 %", ou undefined quando nenhum
 * orçamento chegou aos 80 %.
 */
export function warningTitle(budgets: Budget[]) {
  const sorted = byPercentDesc(budgets)
  const over = sorted.filter((b) => budgetStatus(b.percent, b.remaining).level === 'over')
  const near = sorted.filter(
    (b) => b.percent >= WARNING_PERCENT && budgetStatus(b.percent, b.remaining).level !== 'over',
  )
  const parts = [
    ...(over.length
      ? [
          `${list(over.map((b) => b.categoryName))} ${over.length === 1 ? 'já passou' : 'já passaram'} o limite`,
        ]
      : []),
    ...near.map((b) => `${b.categoryName} está nos ${b.percent} %`),
  ]
  return parts.length ? list(parts) : undefined
}
