import { expect, test } from 'vitest'
import { accountSchema } from './schema'

const valid = {
  name: 'Conta',
  type: 'CHECKING',
  openingBalance: '1250,50',
  openingDate: '2026-01-15',
  creditLimit: '',
  institution: '',
  iban: '',
  cardLastDigits: '',
}

const ptPT = accountSchema('pt-PT')

test.each(['1250,50', '1250.50', '1.250,50', '1250', '-30,5', ' 10 '])(
  'accepts the opening balance "%s"',
  (openingBalance) => {
    expect(ptPT.safeParse({ ...valid, openingBalance }).success).toBe(true)
  },
)

test.each([
  ['name', ' '],
  ['name', 'a'.repeat(101)],
  ['type', 'OTHER'],
  ['openingBalance', ''],
  ['openingBalance', '1,234'],
  // mil ou um vírgula dois? é rejeitado
  ['openingBalance', '1.250'],
  ['openingBalance', '1'.repeat(16)],
  ['openingDate', ''],
  ['openingDate', '2026-02-30'],
  ['creditLimit', '0'],
  ['creditLimit', '0,00'],
  ['creditLimit', '-100'],
  ['creditLimit', '10,123'],
])('rejects %s "%s"', (field, value) => {
  const result = ptPT.safeParse({ ...valid, [field]: value })
  expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field])
})

test.each(['', '1500', '1500,00', '1.500,00', ' 750.5 '])(
  'accepts the credit limit "%s"',
  (creditLimit) => {
    expect(ptPT.safeParse({ ...valid, creditLimit }).success).toBe(true)
  },
)

test('the error message shows the example the en-GB way', () => {
  const result = accountSchema('en-GB').safeParse({ ...valid, openingBalance: '1250,50' })
  expect(result.error?.issues.map((issue) => issue.message)).toEqual([
    'Valor inválido. Usa, por exemplo, 1250.00.',
  ])
})

test('the opening date can be today or earlier, but not in the future', () => {
  const schema = accountSchema('pt-PT', '2026-01-15')
  const parse = (openingDate: string) => schema.safeParse({ ...valid, openingDate })
  expect(parse('2026-01-15').success).toBe(true)
  expect(parse('2025-12-31').success).toBe(true)
  expect(parse('2026-01-16').error?.issues.map((issue) => issue.message)).toEqual([
    'A data de abertura não pode ser no futuro.',
  ])
  // sem o dia de hoje, não há limite
  expect(ptPT.safeParse({ ...valid, openingDate: '2999-01-01' }).success).toBe(true)
})

test('the IBAN is optional, ignores spaces and must look like one', () => {
  const parse = (iban: string) => ptPT.safeParse({ ...valid, iban })
  expect(parse('pt50 0002 0123 1234 5678 9015 4').data?.iban).toBe('PT50000201231234567890154')
  expect(parse('').success).toBe(true)
  expect(parse('1234').success).toBe(false)
})

test('a card keeps only the last 4 digits', () => {
  const parse = (cardLastDigits: string) => ptPT.safeParse({ ...valid, cardLastDigits })
  expect(parse('1190').success).toBe(true)
  expect(parse('').success).toBe(true)
  expect(parse('4111111111111111').success).toBe(false)
})
