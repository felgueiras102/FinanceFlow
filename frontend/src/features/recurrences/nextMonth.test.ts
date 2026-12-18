import { expect, test } from 'vitest'
import { monthlyFrom, numericDate } from './nextMonth'

test.each([
  ['2026-03-12', '2026-04-12', 12],
  ['2026-01-31', '2026-02-28', 31],
  ['2028-01-31', '2028-02-29', 31],
  ['2026-12-31', '2027-01-31', 31],
  ['2026-03-31', '2026-04-30', 31],
])('%s → starts on %s, day %i', (date, startDate, dayOfMonth) => {
  expect(monthlyFrom(date)).toEqual({ startDate, dayOfMonth })
})

test('numericDate shows day/month/year', () => {
  expect(numericDate('2026-04-12')).toBe('12/04/2026')
})
