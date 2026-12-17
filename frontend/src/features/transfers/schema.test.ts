import { expect, test } from 'vitest'
import { transferSchema } from './schema'

const base = {
  fromAccountId: 'a1',
  toAccountId: 'a2',
  amount: '250,00',
  date: '2026-03-10',
  description: '',
}

test('accepts a valid transfer', () => {
  expect(transferSchema.safeParse(base).success).toBe(true)
  expect(transferSchema.safeParse({ ...base, amount: '0.5' }).success).toBe(true)
})

test('rejects the same account on both sides, on the destination field', () => {
  const result = transferSchema.safeParse({ ...base, toAccountId: base.fromAccountId })
  expect(result.success).toBe(false)
  expect(result.error?.issues.map((i) => [i.path, i.message])).toEqual([
    [['toAccountId'], 'Escolhe outra conta'],
  ])
})

test.each(['0', '0,00', '-5', '1,234', '1.250,00', '', '12,5x'])(
  'rejects the amount "%s"',
  (amount) => {
    expect(transferSchema.safeParse({ ...base, amount }).success).toBe(false)
  },
)

test('requires both accounts and a valid date', () => {
  const result = transferSchema.safeParse({
    ...base,
    fromAccountId: '',
    toAccountId: '',
    date: '2026-02-30',
  })
  expect(result.error?.issues.map((i) => i.path[0]).sort()).toEqual([
    'date',
    'fromAccountId',
    'toAccountId',
  ])
})
