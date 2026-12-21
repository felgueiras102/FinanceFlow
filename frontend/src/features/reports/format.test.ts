import { describe, expect, test } from 'vitest'
import { monthEnds, percentText, rangePhrase, topShares } from './format'
import type { CategoryReport } from './types'

describe('rangePhrase', () => {
  test('a month, a quarter and a year', () => {
    expect(rangePhrase({ from: '2026-03-01', to: '2026-03-31' }, 'pt-PT')).toBe('março de 2026')
    expect(rangePhrase({ from: '2026-01-01', to: '2026-03-31' }, 'pt-PT')).toBe(
      'janeiro a março de 2026',
    )
    expect(rangePhrase({ from: '2026-01-01', to: '2026-12-31' }, 'pt_PT')).toBe(
      'janeiro a dezembro de 2026',
    )
  })
  test('full months across two years', () => {
    expect(rangePhrase({ from: '2025-11-01', to: '2026-02-28' }, 'pt-PT')).toBe(
      'novembro de 2025 a fevereiro de 2026',
    )
  })
  test('dates written by hand keep the dates', () => {
    expect(rangePhrase({ from: '2026-01-05', to: '2026-01-20' }, 'pt-PT')).toBe('05–20 jan 2026')
    // fevereiro acaba a 28 em 2026: o dia 27 não fecha o mês
    expect(rangePhrase({ from: '2026-02-01', to: '2026-02-27' }, 'pt-PT')).toBe('01–27 fev 2026')
  })
})

test('percentText always shows the given decimals', () => {
  expect(percentText(41.37, 'pt-PT')).toBe('41,4 %')
  expect(percentText(25.2, 'pt-PT', 0)).toBe('25 %')
  expect(percentText(100, 'pt-PT')).toBe('100,0 %')
})

const report = (totals: string[]): CategoryReport => {
  const total = totals.reduce((sum, t) => sum + Number(t), 0)
  return {
    type: 'EXPENSE',
    currency: 'EUR',
    period: { from: '2026-01-01', to: '2026-03-31' },
    total: total.toFixed(2),
    items: totals.map((t, i) => ({
      categoryId: `c-${i}`,
      name: `Categoria ${i + 1}`,
      total: t,
      percent: ((Number(t) * 100) / total).toFixed(1),
      children: [],
    })),
  }
}

describe('topShares', () => {
  test('the 5 largest and the others together', () => {
    const rows = topShares(
      report(['500.00', '200.00', '100.00', '80.00', '50.00', '40.10', '29.90']),
    )
    expect(rows.map((row) => row.name)).toEqual([
      'Categoria 1',
      'Categoria 2',
      'Categoria 3',
      'Categoria 4',
      'Categoria 5',
      'Outras (2)',
    ])
    const others = rows[5]
    // 40,10 + 29,90 sem erros de vírgula flutuante
    expect(others).toMatchObject({ total: '70.00', others: true })
    expect(others.percent).toBeCloseTo(7, 5)
    expect(rows[0]).toMatchObject({ total: '500.00', percent: 50, others: false })
  })

  test('with only one left over, it shows that category instead of "Outras (1)"', () => {
    const rows = topShares(report(['60.00', '10.00', '10.00', '10.00', '5.00', '5.00']))
    expect(rows).toHaveLength(6)
    expect(rows.some((row) => row.others)).toBe(false)
  })
})

test('the end of each month, up to today', () => {
  expect(monthEnds({ from: '2026-01-01', to: '2026-03-31' }, '2026-12-20')).toEqual([
    '2026-01-31',
    '2026-02-28',
    '2026-03-31',
  ])
  // o mês corrente acaba hoje; os que ainda não começaram ficam de fora
  expect(monthEnds({ from: '2026-11-01', to: '2027-01-31' }, '2026-12-20')).toEqual([
    '2026-11-30',
    '2026-12-20',
  ])
})
