import { describe, expect, test } from 'vitest'
import {
  amountExample,
  amountInput,
  currencySymbol,
  money,
  moneyCompact,
  numericDate,
  parseAmount,
} from './format'

// os separadores de milhares e o espaço antes do € são não separáveis (U+00A0 ou U+202F)
const plain = (text: string) => text.replace(/\s/g, ' ').replace('\u2212', '-')

describe('money', () => {
  test('pt-PT groups the thousands from 1 000 on', () => {
    expect(plain(money('1234.56', 'pt-PT', 'EUR'))).toBe('1 234,56 €')
  })

  test('en-GB', () => {
    expect(money('1234.56', 'en-GB', 'EUR')).toBe('€1,234.56')
  })

  test('accepts the profile spelling pt_PT', () => {
    expect(plain(money('12.3', 'pt_PT', 'EUR'))).toBe('12,30 €')
  })

  test('a negative has the minus sign of the Figma, with a space that does not break', () => {
    expect(money('-412.8', 'pt-PT', 'EUR')).toMatch(/^\u2212\u00a0412,80\s€$/)
    expect(moneyCompact('-168', 'pt-PT', 'EUR')).toMatch(/^\u2212\u00a0168\s€$/)
  })

  test('a value that rounds to zero has no sign', () => {
    expect(plain(money('-0.001', 'pt-PT', 'EUR'))).toBe('0,00 €')
    expect(plain(money('-0', 'pt-PT', 'EUR'))).toBe('0,00 €')
  })
})

test.each([
  ['pt-PT', '12,50', '1250,00'],
  ['en-GB', '12.50', '1250.00'],
])('the example amount in %s', (locale, small, large) => {
  expect(amountExample(12.5, locale)).toBe(small)
  expect(amountExample(1250, locale)).toBe(large)
})

test('an API amount goes into the field with the locale decimal separator', () => {
  expect(amountInput('1500.00', 'pt-PT')).toBe('1500,00')
  expect(amountInput('1500.00', 'en-GB')).toBe('1500.00')
  // a API guarda 4 casas
  expect(amountInput('12.5000', 'pt-PT')).toBe('12,50')
  expect(amountInput('-30', 'pt-PT')).toBe('-30,00')
})

test('a numeric date keeps its day in any time zone and follows the locale', () => {
  expect(numericDate('2026-12-31', 'pt-PT')).toBe('31/12/2026')
  expect(numericDate('2026-04-12', 'en-US')).toBe('04/12/2026')
})

test('the currency symbol', () => {
  expect(currencySymbol('EUR', 'pt-PT')).toBe('€')
  expect(currencySymbol('GBP', 'en-GB')).toBe('£')
})

describe('parseAmount', () => {
  test.each([
    ['1234,56', '1234.56'],
    ['1.234,56', '1234.56'],
    ['1 234,56', '1234.56'],
    ['1\u00A0234,56 €', '1234.56'],
    ['1234.56', '1234.56'],
    ['0.5', '0.5'],
    [' 10 ', '10'],
    ['12 €', '12'],
    ['-30,5', '-30.5'],
    ['−5', '-5'],
    ['1.234.567,00', '1234567.00'],
  ])('pt-PT reads "%s" as %s', (input, expected) => {
    expect(parseAmount(input, 'pt-PT')).toBe(expected)
  })

  test.each(['', 'abc', '12,5x', '12,505', '1.234', '1.23.4,00', '1.234 567,00', '1'.repeat(16)])(
    'pt-PT rejects "%s"',
    (input) => {
      expect(parseAmount(input, 'pt-PT')).toBeNull()
    },
  )

  test.each([
    ['1234.56', '1234.56'],
    ['1,234.56', '1234.56'],
    ['1,234', '1234'],
    ['€12', '12'],
  ])('en-GB reads "%s" as %s', (input, expected) => {
    expect(parseAmount(input, 'en-GB')).toBe(expected)
  })

  test.each(['12,50', '1234,56', '1.234,56'])('en-GB rejects "%s"', (input) => {
    expect(parseAmount(input, 'en-GB')).toBeNull()
  })
})
