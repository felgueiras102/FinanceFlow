import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, ApiError } from '@/lib/api'
import { ForgotPasswordPage } from './ForgotPasswordPage'
import { ResetPasswordPage } from './ResetPasswordPage'
import { renderWithProviders } from './test-utils'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
  refreshCsrfToken: vi.fn().mockResolvedValue(undefined),
}))

beforeEach(() => {
  vi.mocked(apiFetch).mockReset()
})

async function requestLink() {
  renderWithProviders(<ForgotPasswordPage />)
  await userEvent.type(screen.getByLabelText('Email'), 'ana@example.test')
  await userEvent.click(screen.getByRole('button', { name: 'Enviar link' }))
}

async function submitNewPassword() {
  renderWithProviders(<ResetPasswordPage />, '/reset-password?token=abc')
  await userEvent.type(screen.getByLabelText('Nova palavra-passe'), 'uma-palavra-longa')
  await userEvent.type(screen.getByLabelText('Repetir palavra-passe'), 'uma-palavra-longa')
  await userEvent.click(screen.getByRole('button', { name: 'Guardar palavra-passe' }))
}

test('forgot password confirms without revealing whether the account exists', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce({})
  await requestLink()

  expect(await screen.findByText(/Se houver uma conta com ana@example.test/)).toBeInTheDocument()
})

test('forgot password reports a failed request instead of confirming', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Error', status: 429 }))
  await requestLink()

  expect(await screen.findByRole('alert')).toHaveTextContent('Demasiados pedidos.')
  expect(screen.queryByText(/Se houver uma conta/)).not.toBeInTheDocument()
})

test('reset password needs a token', () => {
  renderWithProviders(<ResetPasswordPage />, '/reset-password')

  expect(screen.getByRole('alert')).toHaveTextContent('Pede um link novo')
})

test('reset password sends the token and the new password', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce(undefined)
  await submitNewPassword()

  await vi.waitFor(() => expect(apiFetch).toHaveBeenCalledOnce())
  expect(JSON.parse(vi.mocked(apiFetch).mock.calls[0][1]?.body as string)).toEqual({
    token: 'abc',
    password: 'uma-palavra-longa',
  })
})

test('reset password rejects passwords that do not match', async () => {
  renderWithProviders(<ResetPasswordPage />, '/reset-password?token=abc')
  await userEvent.type(screen.getByLabelText('Nova palavra-passe'), 'uma-palavra-longa')
  await userEvent.type(screen.getByLabelText('Repetir palavra-passe'), 'outra-palavra-longa')
  await userEvent.click(screen.getByRole('button', { name: 'Guardar palavra-passe' }))

  expect(await screen.findByText('As duas palavras-passe não são iguais.')).toBeInTheDocument()
  expect(apiFetch).not.toHaveBeenCalled()
})

test('reset password offers a new link when the token has expired', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Bad Request', status: 400 }))
  await submitNewPassword()

  expect(await screen.findByRole('alert')).toHaveTextContent('A palavra-passe não mudou.')
  expect(screen.getByRole('link', { name: 'Pedir um link novo' })).toBeInTheDocument()
})
