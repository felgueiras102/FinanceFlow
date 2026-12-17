import { expect, test } from 'vitest'
import { accountSchema, toApiAmount } from './schema'

const valid = {
  name: 'Conta',
  type: 'CHECKING',
  openingBalance: '1250,50',
  creditLimit: '',
}

test.each(['1250,50', '1250.50', '1250', '-30,5', ' 10 '])(
  'accepts the opening balance "%s"',
  (openingBalance) => {
    expect(accountSchema.safeParse({ ...valid, openingBalance }).success).toBe(true)
  },
)

test.each([
  ['name', ' '],
  ['name', 'a'.repeat(101)],
  ['type', 'OTHER'],
  ['openingBalance', ''],
  ['openingBalance', '1,234'],
  ['openingBalance', '1.250,50'],
  ['openingBalance', '1'.repeat(16)],
  ['creditLimit', '0'],
  ['creditLimit', '0,00'],
  ['creditLimit', '-100'],
  ['creditLimit', '1.500,00'],
  ['creditLimit', '10,123'],
])('rejects %s "%s"', (field, value) => {
  const result = accountSchema.safeParse({ ...valid, [field]: value })
  expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field])
})

test('converts the decimal comma for the API', () => {
  expect(toApiAmount('1250,50')).toBe('1250.50')
  expect(toApiAmount('1250.50')).toBe('1250.50')
})

test.each(['', '1500', '1500,00', ' 750.5 '])('accepts the credit limit "%s"', (creditLimit) => {
  expect(accountSchema.safeParse({ ...valid, creditLimit }).success).toBe(true)
})
