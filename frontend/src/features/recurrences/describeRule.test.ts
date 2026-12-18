import { expect, test } from 'vitest'
import { describeRule } from './describeRule'
import type { RecurrenceRule } from './types'

type Shape = Pick<RecurrenceRule, 'frequency' | 'intervalCount' | 'dayOfMonth' | 'startDate'>

test.each<[Shape, string]>([
  [
    { frequency: 'MONTHLY', intervalCount: 1, dayOfMonth: 31, startDate: '2027-01-31' },
    'Mensal · dia 31',
  ],
  [
    { frequency: 'MONTHLY', intervalCount: 2, dayOfMonth: 15, startDate: '2027-01-15' },
    'A cada 2 meses · dia 15',
  ],
  [
    { frequency: 'MONTHLY', intervalCount: 3, dayOfMonth: 15, startDate: '2027-01-15' },
    'Trimestral · dia 15',
  ],
  [{ frequency: 'WEEKLY', intervalCount: 1, dayOfMonth: null, startDate: '2027-01-04' }, 'Semanal'],
  [
    { frequency: 'WEEKLY', intervalCount: 2, dayOfMonth: null, startDate: '2027-01-04' },
    'A cada 2 semanas',
  ],
  [{ frequency: 'DAILY', intervalCount: 1, dayOfMonth: null, startDate: '2027-01-04' }, 'Diária'],
  [
    { frequency: 'DAILY', intervalCount: 3, dayOfMonth: null, startDate: '2027-01-04' },
    'A cada 3 dias',
  ],
  [
    { frequency: 'YEARLY', intervalCount: 1, dayOfMonth: 29, startDate: '2028-02-29' },
    'Anual · 29/02',
  ],
  [
    { frequency: 'YEARLY', intervalCount: 2, dayOfMonth: 5, startDate: '2027-07-05' },
    'A cada 2 anos · 05/07',
  ],
])('%o → %s', (rule, text) => {
  expect(describeRule(rule)).toBe(text)
})

test('without a day of the month, uses the day of the start date', () => {
  expect(
    describeRule({
      frequency: 'MONTHLY',
      intervalCount: 1,
      dayOfMonth: null,
      startDate: '2027-01-08',
    }),
  ).toBe('Mensal · dia 8')
})
