import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { BudgetRow } from './BudgetRow'
import type { Budget } from './types'

const budget = (rest: Partial<Budget> = {}): Budget => ({
  id: 'b1',
  categoryId: 'c1',
  categoryName: 'Transportes',
  month: '2026-03',
  limit: '300.00',
  spent: '323.00',
  remaining: '-23.00',
  percent: 107,
  currency: 'EUR',
  ...rest,
})

test('an overspent budget says by how much, in text, with a full bar', () => {
  render(<BudgetRow budget={budget()} locale="pt-PT" />)

  expect(screen.getByText('Excedido em 23 €')).toBeInTheDocument()
  expect(screen.getByText('323 € de 300 €')).toBeInTheDocument()
  const bar = screen.getByRole('progressbar', { name: 'Transportes: 107 % do orçamento usado' })
  expect(bar).toHaveAttribute('aria-valuenow', '100')
  expect(bar).toHaveAttribute('aria-valuetext', '107 %')
  // sem onEdit (no painel), a linha não é um botão
  expect(screen.queryByRole('button')).toBeNull()
})

test('a budget near the limit says so, and amounts keep their cents when not whole', () => {
  render(
    <BudgetRow
      budget={budget({ spent: '183.50', limit: '200.00', remaining: '16.50', percent: 92 })}
      locale="pt-PT"
    />,
  )
  expect(screen.getByText('92 % · restam 16,50 € · Perto do limite')).toBeInTheDocument()
  expect(screen.getByText('183,50 € de 200 €')).toBeInTheDocument()
})

test('a budget within the limit shows the percent and what is left', () => {
  render(
    <BudgetRow
      budget={budget({ spent: '420.00', limit: '600.00', remaining: '180.00', percent: 70 })}
      locale="pt-PT"
    />,
  )
  expect(screen.getByText('70 % · restam 180 €')).toBeInTheDocument()
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '70')
})

test('with onEdit, the row is a button named after the category', async () => {
  const onEdit = vi.fn()
  render(<BudgetRow budget={budget()} locale="pt-PT" onEdit={onEdit} />)
  await userEvent.click(screen.getByRole('button', { name: 'Editar orçamento de Transportes' }))
  expect(onEdit).toHaveBeenCalledOnce()
})
