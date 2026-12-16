import { expect, test } from 'vitest'
import { money } from '@/lib/format'
import { fullMonthName, periodLabel, periodPresets } from './period'

test('presets cover whole months, across years too', () => {
  const [thisMonth, lastMonth] = periodPresets('2028-02-15')
  expect(thisMonth).toMatchObject({ from: '2028-02-01', to: '2028-02-29' })
  expect(lastMonth).toMatchObject({ from: '2028-01-01', to: '2028-01-31' })
  expect(periodPresets('2026-01-10')[1]).toMatchObject({ from: '2025-12-01', to: '2025-12-31' })
})

test.each([
  [{ from: '2026-03-01', to: '2026-03-31' }, '01–31 mar 2026'],
  [{ from: '2025-12-10', to: '2026-01-05' }, '10 dez 2025 – 05 jan 2026'],
  [{ from: '2026-03-01' }, 'Desde 01 mar 2026'],
  [{ to: '2026-03-31' }, 'Até 31 mar 2026'],
  [{}, 'Todo o período'],
])('labels the period %o', (period, label) => {
  expect(periodLabel(period, 'pt-PT')).toBe(label)
})

test('names only complete months', () => {
  const march = { from: '2026-03-01', to: '2026-03-31' }
  expect(fullMonthName(march, 'pt-PT', '2026-05-01')).toBe('março')
  expect(fullMonthName(march, 'pt-PT', '2027-05-01')).toBe('março de 2026')
  expect(fullMonthName({ ...march, to: '2026-03-30' }, 'pt-PT', '2026-05-01')).toBeUndefined()
  expect(fullMonthName({}, 'pt-PT', '2026-05-01')).toBeUndefined()
})

test('formats money in the profile locale, even written with an underscore', () => {
  const plain = (text: string) => text.replace(/\s/g, ' ')
  expect(plain(money('1450.00', 'pt-PT', 'EUR'))).toBe('1 450,00 €')
  expect(plain(money('12.5', 'pt_PT', 'EUR'))).toBe('12,50 €')
})
