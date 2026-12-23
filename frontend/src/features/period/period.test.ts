import { describe, expect, test } from 'vitest'
import {
  currentPeriod,
  lastMonthsOf,
  periodOf,
  periodPhrase,
  periodTitle,
  previousPeriodName,
  shiftPeriod,
  trailingMonths,
  unitNoun,
  unitOf,
} from './period'

const march = { from: '2026-03-01', to: '2026-03-31' }

describe('periodOf', () => {
  test('a month, with the leap day', () => {
    expect(periodOf('month', 2028, 1)).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
  test('the quarter that contains the month', () => {
    expect(periodOf('quarter', 2026, 4)).toEqual({ from: '2026-04-01', to: '2026-06-30' })
    expect(periodOf('quarter', 2026, 11)).toEqual({ from: '2026-10-01', to: '2026-12-31' })
  })
  test('the year', () => {
    expect(periodOf('year', 2026, 7)).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })
})

test('currentPeriod uses the given day', () => {
  expect(currentPeriod('month', '2026-12-19')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  expect(currentPeriod('quarter', '2026-02-10')).toEqual({ from: '2026-01-01', to: '2026-03-31' })
  expect(currentPeriod('year', '2026-02-10')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
})

describe('shiftPeriod', () => {
  test('January minus one month is December of the year before', () => {
    expect(shiftPeriod('month', { from: '2026-01-01', to: '2026-01-31' }, -1)).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    })
  })
  test('moves quarters and years forward', () => {
    expect(shiftPeriod('quarter', { from: '2026-10-01', to: '2026-12-31' }, 1)).toEqual({
      from: '2027-01-01',
      to: '2027-03-31',
    })
    expect(shiftPeriod('year', { from: '2026-01-01', to: '2026-12-31' }, -1)).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
    })
  })
})

test('lastMonthsOf ends in the month where the period ends', () => {
  expect(lastMonthsOf(6, march)).toEqual({ from: '2025-10-01', to: '2026-03-31' })
  expect(lastMonthsOf(6, { from: '2026-01-01', to: '2026-12-31' })).toEqual({
    from: '2026-07-01',
    to: '2026-12-31',
  })
})

describe('unitOf', () => {
  test('recognises full months, quarters and years', () => {
    expect(unitOf(march)).toBe('month')
    expect(unitOf({ from: '2026-04-01', to: '2026-06-30' })).toBe('quarter')
    expect(unitOf({ from: '2026-01-01', to: '2026-12-31' })).toBe('year')
  })
  test('null for dates written by hand', () => {
    expect(unitOf({ from: '2026-01-05', to: '2026-01-20' })).toBeNull()
    expect(unitOf({ from: '2026-02-01', to: '2026-04-30' })).toBeNull()
  })
})

test('labels', () => {
  const q1 = { from: '2026-01-01', to: '2026-03-31' }
  const year = { from: '2026-01-01', to: '2026-12-31' }
  const custom = { from: '2026-01-05', to: '2026-01-20' }
  expect(periodTitle(march, 'pt-PT')).toBe('Março 2026')
  expect(periodTitle(q1, 'pt-PT')).toBe('1.º trimestre 2026')
  expect(periodTitle(year, 'pt-PT')).toBe('2026')
  expect(periodTitle(custom, 'pt-PT')).toBe('5–20 jan 2026')
  expect(periodPhrase(march, 'pt-PT')).toBe('março de 2026')
  expect(periodPhrase(q1, 'pt-PT')).toBe('1.º trimestre de 2026')
  expect(unitNoun('quarter')).toBe('trimestre')
  expect(unitNoun(null)).toBe('período')
})

test('the previous period name only shows the year when it changes', () => {
  expect(previousPeriodName(march, 'pt-PT')).toBe('fevereiro')
  expect(previousPeriodName({ from: '2026-01-01', to: '2026-01-31' }, 'pt-PT')).toBe(
    'dezembro de 2025',
  )
  expect(previousPeriodName({ from: '2026-04-01', to: '2026-06-30' }, 'pt-PT')).toBe(
    '1.º trimestre',
  )
  expect(previousPeriodName({ from: '2026-01-01', to: '2026-12-31' }, 'pt-PT')).toBe('2025')
  expect(previousPeriodName({ from: '2026-01-05', to: '2026-01-20' }, 'pt-PT')).toBe(
    'período anterior',
  )
})

describe('trailingMonths', () => {
  const today = '2026-03-12'
  test('says "últimos" only when they end in the current month', () => {
    expect(trailingMonths(12, '2026-03-31', today, 'pt-PT')).toBe('últimos 12 meses')
    expect(trailingMonths(12, '2026-02-28', today, 'pt-PT')).toBe('12 meses até fevereiro de 2026')
    expect(trailingMonths(6, '2025-03-31', today, 'pt-PT')).toBe('6 meses até março de 2025')
  })
  test('a single month is named', () => {
    expect(trailingMonths(1, '2026-03-12', today, 'pt-PT')).toBe('março de 2026')
  })
})
