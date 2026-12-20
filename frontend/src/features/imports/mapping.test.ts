import { describe, expect, test } from 'vitest'
import {
  assignRole,
  guessDateFormat,
  guessDecimalSeparator,
  guessRoles,
  looksLikeHeader,
  rolesFromMapping,
  toMapping,
} from './mapping'

const extra = { dateFormat: 'd/m/Y', decimalSeparator: ',', hasHeader: true } as const

describe('guessRoles', () => {
  test('recognises the usual Portuguese headers', () => {
    expect(guessRoles(['Data', 'Descrição', 'Valor'])).toEqual(['date', 'description', 'amount'])
    expect(guessRoles(['Montante', 'Movimento', 'DATA'])).toEqual(['amount', 'description', 'date'])
  })

  test('gives each role to the first matching column only (Figma: CGD)', () => {
    expect(
      guessRoles(['DATA MOV.', 'DATA VALOR', 'DESCRIÇÃO', 'DÉBITO', 'CRÉDITO', 'SALDO']),
    ).toEqual(['date', 'ignore', 'description', 'debit', 'credit', 'ignore'])
  })

  test('ignores what it does not know', () => {
    expect(guessRoles(['Referência', ''])).toEqual(['ignore', 'ignore'])
  })
})

describe('assignRole', () => {
  test('moves a role from one column to another', () => {
    expect(assignRole(['date', 'ignore', 'description'], 1, 'date')).toEqual([
      'ignore',
      'date',
      'description',
    ])
  })

  test('Valor replaces Débito and Crédito, and the other way round', () => {
    expect(assignRole(['debit', 'credit', 'ignore'], 2, 'amount')).toEqual([
      'ignore',
      'ignore',
      'amount',
    ])
    expect(assignRole(['amount', 'ignore'], 1, 'debit')).toEqual(['ignore', 'debit'])
  })

  test('many columns can be ignored', () => {
    expect(assignRole(['ignore', 'date'], 1, 'ignore')).toEqual(['ignore', 'ignore'])
  })
})

describe('toMapping', () => {
  test('needs the date and the description', () => {
    expect(toMapping(['ignore', 'description', 'amount'], extra)).toBe(
      'Indica a coluna da data e a da descrição.',
    )
  })

  test('needs the amount, or debit and credit, but not both', () => {
    expect(toMapping(['date', 'description'], extra)).toBe(
      'Indica a coluna do valor, ou as de débito e crédito.',
    )
    expect(toMapping(['date', 'description', 'amount', 'debit', 'credit'], extra)).toBe(
      'Indica a coluna do valor, ou as de débito e crédito.',
    )
    expect(toMapping(['date', 'description', 'debit'], extra)).toBe(
      'Indica a coluna do valor, ou as de débito e crédito.',
    )
  })

  test('builds the mapping with a signed amount column', () => {
    expect(toMapping(['date', 'description', 'amount'], extra)).toEqual({
      ...extra,
      dateColumn: 0,
      descriptionColumn: 1,
      amountColumn: 2,
    })
  })

  test('builds the mapping with debit and credit columns', () => {
    expect(
      toMapping(['date', 'ignore', 'description', 'debit', 'credit', 'ignore'], extra),
    ).toEqual({ ...extra, dateColumn: 0, descriptionColumn: 2, debitColumn: 3, creditColumn: 4 })
  })

  test('rolesFromMapping ignores the null columns the API sends', () => {
    expect(
      rolesFromMapping(
        {
          ...extra,
          dateColumn: 0,
          descriptionColumn: 2,
          amountColumn: null,
          debitColumn: 3,
          creditColumn: 4,
        },
        6,
      ),
    ).toEqual(['date', 'ignore', 'description', 'debit', 'credit', 'ignore'])
  })

  test('round-trips through rolesFromMapping', () => {
    const roles = ['date', 'ignore', 'description', 'debit', 'credit'] as const
    const mapping = toMapping([...roles], extra)
    expect(typeof mapping).toBe('object')
    expect(rolesFromMapping(mapping as Exclude<typeof mapping, string>, 5)).toEqual(roles)
  })
})

describe('guessing the format from the file', () => {
  test('date format', () => {
    expect(guessDateFormat(['', '01/03/2026'])).toBe('d/m/Y')
    expect(guessDateFormat(['01-03-2026'])).toBe('d-m-Y')
    expect(guessDateFormat(['01.03.2026'])).toBe('d.m.Y')
    expect(guessDateFormat(['2026-03-01'])).toBe('Y-m-d')
    expect(guessDateFormat(['ontem'])).toBe('d/m/Y')
  })

  test('decimal separator', () => {
    expect(guessDecimalSeparator(['-45,20'])).toBe(',')
    expect(guessDecimalSeparator(['1.850,00 €'])).toBe(',')
    expect(guessDecimalSeparator(['1,234.56'])).toBe('.')
    expect(guessDecimalSeparator(['1.234', '12.30'])).toBe('.') // "1.234" não decide
    expect(guessDecimalSeparator(['abc', '12'])).toBe(',')
  })

  test('a header row has no dates nor numbers', () => {
    expect(looksLikeHeader(['Data', 'Descrição', 'Valor'])).toBe(true)
    expect(looksLikeHeader(['01/03/2026', 'Pingo Doce', '-38,12'])).toBe(false)
  })
})
