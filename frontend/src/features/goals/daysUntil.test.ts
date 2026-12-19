import { expect, test } from 'vitest'
import { daysUntil } from './daysUntil'

test('counts calendar days from today (local)', () => {
  const today = new Date(2026, 2, 12, 23, 30) // já perto da meia-noite local
  expect(daysUntil('2026-03-12', today)).toBe(0)
  expect(daysUntil('2026-03-13', today)).toBe(1)
  expect(daysUntil('2026-03-11', today)).toBe(-1)
  expect(daysUntil('2026-04-12', today)).toBe(31)
})

test('is not off by one across the March daylight saving change', () => {
  expect(daysUntil('2027-03-29', new Date(2027, 2, 27))).toBe(2)
  expect(daysUntil('2027-03-27', new Date(2027, 2, 29))).toBe(-2)
  // e na de outubro
  expect(daysUntil('2026-10-26', new Date(2026, 9, 24, 12))).toBe(2)
})

test('accepts today as YYYY-MM-DD in the user time zone', () => {
  expect(daysUntil('2026-12-31', '2026-12-19')).toBe(12)
  expect(daysUntil('2026-12-19', '2026-12-19')).toBe(0)
  expect(daysUntil('2025-12-31', '2026-01-01')).toBe(-1)
})
