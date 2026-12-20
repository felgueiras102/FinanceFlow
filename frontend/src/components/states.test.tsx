import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { ErrorState, RefreshError } from './states'

test('the error state says what failed, that the data is safe, and retries', async () => {
  const onRetry = vi.fn()
  render(<ErrorState what="as contas" onRetry={onRetry} />)

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Não foi possível carregar as contasOs teus dados estão guardados. Tenta de novo daqui a pouco.',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
  expect(onRetry).toHaveBeenCalledOnce()
})

test('the error state has a generic subject when none is given', () => {
  render(<ErrorState onRetry={vi.fn()} />)
  expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar os dados')
})

test('a failed refresh keeps the data and only warns', async () => {
  const onRetry = vi.fn()
  render(<RefreshError onRetry={onRetry} />)

  expect(screen.getByRole('status')).toHaveTextContent(
    'Não foi possível atualizar. Estás a ver os dados de há pouco.',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
  expect(onRetry).toHaveBeenCalledOnce()
})
