import { expect, test } from 'vitest'
import { inAccount, readAmount, toAccount } from './messages'
import { batch, importRow } from './testing'

const mapping = batch().mapping!
const split = { ...mapping, amountColumn: null, debitColumn: 2, creditColumn: 3 }
const row = (...cells: string[]) =>
  importRow(3, { amount: null, raw: ['31/02/2026', 'MEO', ...cells] })

test('reads the amount of a row whose error is somewhere else', () => {
  expect(readAmount(row('-1.042,99'), mapping)).toBe('-1042.99')
  expect(readAmount(row('1,042.99 €'), { ...mapping, decimalSeparator: '.' })).toBe('1042.99')
  // a coluna diz o sentido
  expect(readAmount(row('42,99', ''), split)).toBe('-42.99')
  expect(readAmount(row('', '80,00'), split)).toBe('80.00')
})

test('does not guess when the amount is not a number', () => {
  expect(readAmount(row('abc'), mapping)).toBeNull()
  expect(readAmount(row(''), mapping)).toBeNull()
  expect(readAmount(row('42,99'), null)).toBeNull()
  // valores nas duas colunas: não se sabe qual conta
  expect(readAmount(row('42,99', '80,00'), split)).toBeNull()
  expect(readAmount({ ...row('42,999,1'), errorCode: 'INVALID_AMOUNT' }, mapping)).toBeNull()
})

test('names the account without repeating the word', () => {
  expect(toAccount('Conta à ordem')).toBe('a Conta à ordem')
  expect(toAccount('Poupança')).toBe('a conta Poupança')
  expect(inAccount('Conta à ordem')).toBe('na Conta à ordem')
  expect(inAccount('Poupança')).toBe('na conta Poupança')
})
