import { describe, expect, it } from 'vitest'
import type { Category } from '@/features/categories/tree'
import { isMonth, monthLabel, monthProgress, shiftMonth } from './month'
import { budgetTotals, byPercentDesc, warningTitle } from './summary'
import type { Budget } from './types'

const budget = (categoryId: string, limit: string, spent: string, percent: number): Budget => ({
  id: `b-${categoryId}`,
  categoryId,
  categoryName: categoryId,
  month: '2026-03',
  limit,
  spent,
  remaining: (Number(limit) - Number(spent)).toFixed(2),
  percent,
  currency: 'EUR',
})

const category = (id: string, parentId: string | null = null): Category => ({
  id,
  name: id,
  kind: 'EXPENSE',
  parentId,
  archived: false,
})

describe('budgetTotals', () => {
  it('adds in whole cents', () => {
    const totals = budgetTotals(
      [budget('a', '0.10', '0.10', 100), budget('b', '0.20', '0.05', 25)],
      [],
    )
    expect(totals).toEqual({ limit: 0.3, spent: 0.15, available: 0.15, percent: 50 })
  })

  it('counts only the parent when a subcategory also has a budget', () => {
    const categories = [category('Casa'), category('Renda', 'Casa'), category('Lazer')]
    const budgets = [
      budget('Casa', '600.00', '420.00', 70),
      budget('Renda', '450.00', '400.00', 89),
      budget('Lazer', '200.00', '96.00', 48),
    ]
    expect(budgetTotals(budgets, categories)).toMatchObject({ limit: 800, spent: 516 })
    // sem o orçamento da mãe, a subcategoria conta
    expect(budgetTotals(budgets.slice(1), categories)).toMatchObject({ limit: 650, spent: 496 })
  })

  it('rounds the percentage down, like the API', () => {
    expect(budgetTotals([budget('a', '100.00', '79.90', 79)], []).percent).toBe(79)
  })

  it('the available amount can be negative', () => {
    expect(budgetTotals([budget('a', '150.00', '168.00', 112)], []).available).toBe(-18)
  })
})

describe('warningTitle', () => {
  it('names the budgets from 80 %, the largest first', () => {
    const budgets = [
      budget('Restauração', '200.00', '184.00', 92),
      budget('Casa', '600.00', '420.00', 70),
      budget('Transportes', '150.00', '168.00', 112),
    ]
    expect(warningTitle(budgets)).toBe('Transportes já passou o limite e Restauração está nos 92 %')
    expect(byPercentDesc(budgets).map((b) => b.percent)).toEqual([112, 92, 70])
  })

  it('groups the budgets over the limit', () => {
    const budgets = [
      budget('Lazer', '100.00', '120.00', 120),
      budget('Saúde', '100.00', '110.00', 110),
      budget('Casa', '100.00', '85.00', 85),
      budget('Água', '100.00', '80.00', 80),
    ]
    expect(warningTitle(budgets)).toBe(
      'Lazer e Saúde já passaram o limite, Casa está nos 85 % e Água está nos 80 %',
    )
  })

  it('is undefined below 80 %', () => {
    expect(warningTitle([budget('Casa', '600.00', '474.00', 79)])).toBeUndefined()
  })
})

describe('month helpers', () => {
  it('validates and shifts months across years', () => {
    expect(isMonth('2026-12')).toBe(true)
    expect(isMonth('2026-13')).toBe(false)
    expect(isMonth('ontem')).toBe(false)
    expect(isMonth('0000-01')).toBe(false)
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })

  it('labels the month', () => {
    expect(monthLabel('2026-03', 'pt-PT')).toBe('Março 2026')
    expect(monthLabel('2026-03', 'pt_PT', true)).toBe('Março de 2026')
  })

  it('says how much of the month is left', () => {
    expect(monthProgress('2026-03', '2026-03-12')).toBe('19 dias até ao fim do mês')
    expect(monthProgress('2026-03', '2026-03-30')).toBe('1 dia até ao fim do mês')
    expect(monthProgress('2026-03', '2026-03-31')).toBe('Último dia do mês')
    expect(monthProgress('2026-02', '2026-03-12')).toBe('Mês terminado')
    expect(monthProgress('2026-04', '2026-03-12')).toBe('Ainda não começou')
  })
})
