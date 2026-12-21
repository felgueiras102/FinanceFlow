import { expect, test } from 'vitest'
import { next30Days } from './forecast'
import type { RecurrenceRule } from './types'

const rule = (rest: Partial<RecurrenceRule>) =>
  ({
    type: 'EXPENSE',
    amount: '34.90',
    currency: 'EUR',
    frequency: 'MONTHLY',
    intervalCount: 1,
    dayOfMonth: 5,
    startDate: '2026-01-05',
    endDate: null,
    nextOccurrenceDate: '2026-04-05',
    status: 'ACTIVE',
    ...rest,
  }) as RecurrenceRule

test('sums what the active rules create in the next 30 days, income minus expenses', () => {
  const rules = [
    rule({}), // 05 abr
    rule({
      type: 'INCOME',
      amount: '1450.00',
      dayOfMonth: 11,
      startDate: '2026-01-11',
      nextOccurrenceDate: '2026-04-11',
    }),
    rule({
      frequency: 'WEEKLY',
      amount: '10.00',
      dayOfMonth: null,
      startDate: '2026-03-02',
      nextOccurrenceDate: '2026-03-16',
    }), // 16, 23, 30 mar, 6 abr
    rule({ status: 'PAUSED', amount: '999.00' }),
    rule({ nextOccurrenceDate: '2026-05-05' }), // fora dos 30 dias
  ]
  expect(next30Days(rules, '2026-03-12')).toBeCloseTo(1450 - 34.9 - 40, 2)
})
