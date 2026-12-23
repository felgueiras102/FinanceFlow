import { screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, ApiError } from '@/lib/api'
import { renderWithProviders } from './test-utils'
import { VerifyEmailPage } from './VerifyEmailPage'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(apiFetch).mockReset()
})

test('after confirming, the way in is one click away', async () => {
  vi.mocked(apiFetch).mockResolvedValue({})
  renderWithProviders(<VerifyEmailPage />, '/verify-email?id=1&signature=x')

  expect(await screen.findByRole('heading', { name: 'Email confirmado' })).toBeInTheDocument()
  expect(apiFetch).toHaveBeenCalledWith('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ query: 'id=1&signature=x' }),
  })
  // "/" e não "/login": quem já tem sessão segue logo para o painel
  expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/')
})

test('an expired link says how to get another one', async () => {
  vi.mocked(apiFetch).mockRejectedValue(new ApiError({ title: 'Bad Request', status: 400 }))
  renderWithProviders(<VerifyEmailPage />, '/verify-email?id=1')

  expect(await screen.findByRole('alert')).toHaveTextContent(/cria a conta outra vez/)
  expect(screen.getByRole('link', { name: 'Pedir outro link' })).toHaveAttribute(
    'href',
    '/register',
  )
})
