import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { GoalCard } from './GoalCard'
import type { SavingsGoal } from './types'

const goal = (rest: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id: 'g1',
  name: 'Fundo de emergência',
  targetAmount: '6000.00',
  currency: 'EUR',
  targetDate: '2026-12-31',
  status: 'ACTIVE',
  contributed: '2700.00',
  remaining: '3300.00',
  progressPercent: 45,
  ...rest,
})

const renderCard = (g: SavingsGoal, today = '2026-03-12') => {
  const onEdit = vi.fn()
  const onContribute = vi.fn()
  render(
    <GoalCard goal={g} locale="pt-PT" today={today} onEdit={onEdit} onContribute={onContribute} />,
  )
  return { onEdit, onContribute }
}

// o toHaveTextContent trata os espaços especiais do Intl como espaços normais
const card = () => screen.getByRole('heading').closest('[data-slot=card]')!

test('an active goal shows the amounts, the deadline, the bar and Contribuir', async () => {
  const { onEdit, onContribute } = renderCard(goal())
  expect(card()).toHaveTextContent('Prazo: dezembro de 2026')
  expect(card()).toHaveTextContent('2 700,00 €de 6 000,00 €')
  expect(card()).toHaveTextContent('45 % · Faltam 3 300,00 €')
  expect(card()).not.toHaveTextContent('prazo terminado')
  expect(
    screen.getByRole('progressbar', { name: 'Fundo de emergência: 45 % do objetivo' }),
  ).toHaveAttribute('aria-valuenow', '45')
  expect(screen.queryByText('Atingido')).toBeNull()

  await userEvent.click(screen.getByRole('button', { name: 'Contribuir para Fundo de emergência' }))
  expect(onContribute).toHaveBeenCalledOnce()
  expect(onEdit).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Editar objetivo Fundo de emergência' }))
  expect(onEdit).toHaveBeenCalledOnce()
})

test('an ACHIEVED goal is highlighted with "Atingido" and has no Contribuir', () => {
  renderCard(
    goal({
      name: 'Portátil novo',
      targetAmount: '800.00',
      contributed: '850.00',
      remaining: '0.00',
      progressPercent: 106,
      status: 'ACHIEVED',
      targetDate: '2026-01-31',
    }),
  )
  expect(screen.getByText('Atingido')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Contribuir/ })).toBeNull()
  expect(card()).toHaveClass('ring-acento')
  expect(card()).toHaveTextContent('106 % · Objetivo atingido')
  // o prazo passou, mas o objetivo foi atingido
  expect(card()).not.toHaveTextContent('prazo terminado')
  // a barra não sai do cartão; o número real fica no texto
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
})

test('an ACTIVE goal past its deadline says so', () => {
  renderCard(goal({ targetDate: '2026-03-11' }), '2026-03-12')
  expect(card()).toHaveTextContent('45 % · Faltam 3 300,00 € · prazo terminado')
  expect(screen.getByText('· prazo terminado', { exact: false })).toHaveClass('text-aviso-texto')
})

test('on the deadline day the deadline has not ended yet', () => {
  renderCard(goal({ targetDate: '2026-03-12' }), '2026-03-12')
  expect(card()).not.toHaveTextContent('prazo terminado')
})

test('without a deadline, no deadline line', () => {
  renderCard(goal({ targetDate: null, name: 'Revisão do carro' }))
  expect(card()).not.toHaveTextContent('Prazo')
})
