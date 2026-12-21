import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, ApiError } from '@/lib/api'
import { RegisterPage } from './RegisterPage'
import { renderWithProviders } from './test-utils'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
  refreshCsrfToken: vi.fn().mockResolvedValue(undefined),
}))

beforeEach(() => {
  vi.mocked(apiFetch).mockReset()
})

async function submit(password: string) {
  renderWithProviders(<RegisterPage />)
  await userEvent.type(screen.getByLabelText('Email'), 'rita@example.test')
  await userEvent.type(screen.getByLabelText('Palavra-passe'), password)
  await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
}

test('rejects a short password before calling the API', async () => {
  await submit('curta')

  expect(await screen.findByText('Usa pelo menos 12 caracteres.')).toBeInTheDocument()
  expect(apiFetch).not.toHaveBeenCalled()
})

test('sends the form with the browser timezone and locale', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce({})
  await submit('uma-palavra-longa')

  await vi.waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/auth/register', expect.anything()))
  expect(JSON.parse(vi.mocked(apiFetch).mock.calls[0][1]?.body as string)).toEqual({
    name: '',
    email: 'rita@example.test',
    password: 'uma-palavra-longa',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    locale: navigator.language,
  })
})

test('shows API validation errors next to the field', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({
      title: 'Unprocessable Content',
      status: 422,
      errors: { timezone: ['This value is not a valid timezone.'] },
    }),
  )
  await submit('uma-palavra-longa')

  await screen.findByText('This value is not a valid timezone.')
  expect(screen.getByLabelText('Fuso horário')).toHaveAccessibleDescription(
    'This value is not a valid timezone.',
  )
})

test('shows a conflict next to the email', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Conflict', status: 409 }))
  await submit('uma-palavra-longa')

  await screen.findByText('Já existe uma conta com este email.')
  expect(screen.getByLabelText('Email')).toBeInvalid()
})

test('asks to confirm the email after registering', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce({})
  await submit('uma-palavra-longa')

  expect(await screen.findByRole('heading', { name: 'Confirma o teu email' })).toBeInTheDocument()
  expect(screen.getByText(/rita@example.test/)).toBeInTheDocument()
  // a API já abriu a sessão: segue para o painel sem novo login
  expect(apiFetch).toHaveBeenCalledWith('/me')
  expect(screen.getByRole('link', { name: 'Continuar para o painel' })).toHaveAttribute('href', '/')
})
