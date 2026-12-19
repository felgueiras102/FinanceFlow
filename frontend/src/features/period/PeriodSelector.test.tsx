import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import type { Period } from './period'
import { PeriodSelector } from './PeriodSelector'

function Harness({ initial, onChange }: { initial: Period; onChange?: (p: Period) => void }) {
  const [period, setPeriod] = useState(initial)
  return (
    <>
      <PeriodSelector
        value={period}
        onChange={(next) => {
          onChange?.(next)
          setPeriod(next)
        }}
        locale="pt-PT"
        today="2026-12-19"
      />
      <output aria-label="valor">{`${period.from}/${period.to}`}</output>
    </>
  )
}

test('switching the unit goes to the current month, quarter or year', async () => {
  render(<Harness initial={{ from: '2026-03-01', to: '2026-03-31' }} />)
  const group = screen.getByRole('radiogroup', { name: 'Período' })
  expect(screen.getByRole('radio', { name: 'Mês' })).toBeChecked()
  expect(group).toBeInTheDocument()

  await userEvent.click(screen.getByRole('radio', { name: 'Trimestre' }))
  expect(screen.getByRole('status', { name: 'valor' })).toHaveTextContent('2026-10-01/2026-12-31')
  expect(screen.getByRole('button', { name: 'Período: 4.º trimestre 2026' })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('radio', { name: 'Ano' }))
  expect(screen.getByRole('status', { name: 'valor' })).toHaveTextContent('2026-01-01/2026-12-31')
  expect(screen.getByRole('button', { name: 'Período: 2026' })).toBeInTheDocument()
})

test('the arrows move to the previous and next period', async () => {
  const onChange = vi.fn()
  render(<Harness initial={{ from: '2026-01-01', to: '2026-01-31' }} onChange={onChange} />)
  await userEvent.click(screen.getByRole('button', { name: 'Período: Janeiro 2026' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Período anterior' }))
  expect(onChange).toHaveBeenLastCalledWith({ from: '2025-12-01', to: '2025-12-31' })
  expect(screen.getByRole('button', { name: 'Período: Dezembro 2025' })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Período seguinte' }))
  await userEvent.click(screen.getByRole('button', { name: 'Período seguinte' }))
  expect(onChange).toHaveBeenLastCalledWith({ from: '2026-02-01', to: '2026-02-28' })
})

test('with dates written by hand, no unit is checked and the button shows the dates', () => {
  render(<Harness initial={{ from: '2026-01-05', to: '2026-01-20' }} />)
  for (const name of ['Mês', 'Trimestre', 'Ano']) {
    expect(screen.getByRole('radio', { name })).not.toBeChecked()
  }
  expect(screen.getByRole('button', { name: 'Período: 05–20 jan 2026' })).toBeInTheDocument()
})
