import { expect, test } from 'vitest'
import { accountActivity, accountSubtitle } from './describe'
import type { Account } from './types'

const account = (rest: Partial<Account>) =>
  ({
    type: 'CHECKING',
    institution: null,
    iban: null,
    cardLastDigits: null,
    transactionCount: 0,
    lastTransactionDate: null,
    ...rest,
  }) as Account

test.each([
  [{ institution: 'CGD', iban: 'PT50000201231234567890154' }, 'CGD · PT50 ···· 0154'],
  [{ type: 'SAVINGS' as const, institution: 'CGD' }, 'CGD · conta poupança'],
  [{ type: 'CREDIT_CARD' as const, institution: 'Visa', cardLastDigits: '1190' }, 'Visa ···· 1190'],
  [{ type: 'CASH' as const }, 'Dinheiro físico'],
  [{}, 'À ordem'],
])('describes %o as "%s"', (rest, text) => {
  expect(accountSubtitle(account(rest))).toBe(text)
})

test.each([
  ['2026-03-12', 'Atualizado hoje · 86 movimentos'],
  ['2026-03-11', 'Atualizado ontem · 86 movimentos'],
  ['2026-03-09', 'Atualizado há 3 dias · 86 movimentos'],
  ['2025-12-01', 'Último movimento a 01 dez 2025 · 86 movimentos'],
])('the last movement on %s reads "%s"', (lastTransactionDate, text) => {
  const value = accountActivity(
    account({ transactionCount: 86, lastTransactionDate }),
    '2026-03-12',
    'pt-PT',
  )
  expect(value.replace(/\s/g, ' ')).toBe(text)
})
