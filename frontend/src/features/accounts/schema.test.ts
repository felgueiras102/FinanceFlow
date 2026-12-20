import { expect, test } from 'vitest'
import { accountSchema } from './schema'

const valid = {
  name: 'Conta',
  type: 'CHECKING',
  openingBalance: '1250,50',
  creditLimit: '',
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
