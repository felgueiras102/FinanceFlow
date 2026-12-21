import { fireEvent, render, screen } from '@testing-library/react'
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
  allocated: '0.00',
  available: '0.00',
  warning: false,
  institution: null,
  iban: null,
  cardLastDigits: null,
  lastTransactionDate: null,
})

const save = () => userEvent.click(screen.getByRole('button', { name: 'Guardar transação' }))

test('changing the type clears the category and filters the options', async () => {
  const onSubmit = vi.fn()
  render(
    <TransactionForm
      locale="pt-PT"
      categories={categories}
      accounts={[]}
      onSubmit={onSubmit}
      defaultValues={{ type: 'EXPENSE', categoryId: 'c1' }}
    />,
  )
  expect(screen.getByRole('radio', { name: 'Despesa' })).toBeChecked()
  expect(screen.getByRole('combobox', { name: 'Categoria' })).toHaveTextContent('Supermercado')

  await userEvent.click(screen.getByRole('radio', { name: 'Receita' }))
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
      locale="pt-PT"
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

test('"Repeat every month" only shows when creating', () => {
  const { unmount } = render(
    <TransactionForm
      locale="pt-PT"
      categories={categories}
      accounts={[account('1')]}
      onSubmit={vi.fn()}
    />,
  )
  expect(screen.getByRole('switch', { name: 'Repetir todos os meses' })).not.toBeChecked()
  unmount()

  render(
    <TransactionForm
      locale="pt-PT"
      categories={categories}
      accounts={[account('1')]}
      onSubmit={vi.fn()}
      defaultValues={{ accountId: '1', categoryId: 'c1', amount: '5', date: '2026-03-12' }}
      editing
    />,
  )
  expect(screen.queryByRole('switch')).toBeNull()
  expect(screen.queryByText('Repetir todos os meses')).toBeNull()
})

test('says when the next one is created, and warns about past months', async () => {
  render(
    <TransactionForm
      locale="pt-PT"
      categories={categories}
      accounts={[account('1')]}
      onSubmit={vi.fn()}
      defaultValues={{ date: '2026-03-31' }}
      today="2026-03-31"
    />,
  )
  const repeat = screen.getByRole('switch', { name: 'Repetir todos os meses' })
  expect(repeat).toHaveAccessibleDescription(
    'Cria uma recorrência mensal a partir desta transação.',
  )
  await userEvent.click(repeat)
  // 31 de março repete-se no último dia de abril
  expect(repeat).toHaveAccessibleDescription('A próxima é criada a 30/04/2026.')

  fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2025-12-15' } })
  expect(repeat).toHaveAccessibleDescription(
    'A próxima é criada a 15/01/2026. Vamos criar também as dos meses que já passaram.',
  )
})

test('preselects the only active account and submits the values', async () => {
  const onSubmit = vi.fn()
  render(
    <TransactionForm
      locale="pt-PT"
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
