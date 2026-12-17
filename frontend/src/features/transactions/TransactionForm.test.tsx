import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import type { Account } from '@/features/accounts/types'
import type { Category } from '@/features/categories/tree'
import { TransactionForm } from './TransactionForm'

const categories: Category[] = [
  { id: 'c1', name: 'Supermercado', kind: 'EXPENSE', parentId: null, archived: false },
  { id: 'c2', name: 'Salário', kind: 'INCOME', parentId: null, archived: false },
  { id: 'c3', name: 'Antiga', kind: 'INCOME', parentId: null, archived: true },
]
const account = (id: string, archived = false): Account => ({
  id,
  name: `Conta ${id}`,
  type: 'CHECKING',
  openingBalance: '0.00',
  openingDate: '2026-01-01',
  currency: 'EUR',
  archived,
  balance: '0.00',
  transactionCount: 0,
  archivedAt: null,
  creditLimit: null,
  creditUsed: null,
  creditAvailable: null,
})

const save = () => userEvent.click(screen.getByRole('button', { name: 'Guardar transação' }))

test('changing the type clears the category and filters the options', async () => {
  const onSubmit = vi.fn()
  render(
    <TransactionForm
      categories={categories}
      accounts={[]}
      onSubmit={onSubmit}
      defaultValues={{ type: 'EXPENSE', categoryId: 'c1' }}
    />,
  )
  expect(screen.getByRole('radio', { name: 'Despesa' })).toBeChecked()
  expect(screen.getByRole('combobox', { name: 'Categoria' })).toHaveTextContent('Supermercado')

  await userEvent.click(screen.getByRole('radio', { name: 'Rendimento' }))
  await save()
  expect(
    await screen.findByText('Escolhe uma categoria', { selector: '[role=alert]' }),
  ).toBeVisible()

  await userEvent.click(screen.getByRole('combobox', { name: 'Categoria' }))
  const options = await screen.findAllByRole('option')
  expect(options.map((o) => o.textContent)).toEqual(['Salário'])
  expect(onSubmit).not.toHaveBeenCalled()
})

test.each([
  ['0', 'O valor tem de ser maior do que zero'],
  ['0,00', 'O valor tem de ser maior do que zero'],
  ['12,505', 'Valor inválido (ex.: 12,50)'],
  ['-5', 'Valor inválido (ex.: 12,50)'],
])('rejects the amount %s', async (amount, message) => {
  const onSubmit = vi.fn()
  render(
    <TransactionForm
      categories={categories}
      accounts={[account('1')]}
      onSubmit={onSubmit}
      defaultValues={{ categoryId: 'c1', date: '2026-03-12' }}
    />,
  )
  await userEvent.type(screen.getByLabelText('Montante'), amount)
  await save()
  expect(await screen.findByText(message)).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})

test('preselects the only active account and submits the values', async () => {
  const onSubmit = vi.fn()
  render(
    <TransactionForm
      categories={categories}
      accounts={[account('1'), account('2', true)]}
      onSubmit={onSubmit}
      defaultValues={{ categoryId: 'c1', date: '2026-03-12' }}
    />,
  )
  expect(screen.getByRole('combobox', { name: 'Conta' })).toHaveTextContent('Conta 1')
  await userEvent.type(screen.getByLabelText('Montante'), '12,50')
  await userEvent.type(screen.getByLabelText('Descrição'), 'Pingo Doce')
  await save()
  expect(onSubmit).toHaveBeenCalledWith({
    type: 'EXPENSE',
    accountId: '1',
    categoryId: 'c1',
    amount: '12,50',
    date: '2026-03-12',
    description: 'Pingo Doce',
  })
})
