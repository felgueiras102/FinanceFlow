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

  await screen.findByText('Escolhe um fuso horário válido.')
  expect(screen.getByLabelText('Fuso horário')).toHaveAccessibleDescription(
    'Escolhe um fuso horário válido.',
  )
})

test('a leaked password is explained next to the field', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({
      title: 'Unprocessable Content',
      status: 422,
      errors: { password: ['This password appeared in a data breach. Choose another one.'] },
    }),
  )
  await submit('uma-palavra-longa')

  await screen.findByText(/apareceu numa fuga de dados/)
  expect(screen.getByLabelText('Palavra-passe')).toBeInvalid()
})

test('asks to confirm the email after registering', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce({})
  await submit('uma-palavra-longa')

  expect(await screen.findByRole('heading', { name: 'Confirma o teu email' })).toBeInTheDocument()
  expect(screen.getByText(/rita@example.test/)).toBeInTheDocument()
  // sem sessão: só se entra depois de abrir o link
  expect(apiFetch).not.toHaveBeenCalledWith('/me')
  expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login')
})

test('sends the link again by repeating the registration', async () => {
  vi.mocked(apiFetch).mockResolvedValue({})
  await submit('uma-palavra-longa')
  await userEvent.click(await screen.findByRole('button', { name: 'Enviar outra vez' }))

  expect(await screen.findByRole('button', { name: 'Email enviado' })).toBeDisabled()
  const [first, second] = vi.mocked(apiFetch).mock.calls
  expect(second).toEqual(first)
})

test('explains why the link could not be sent again', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce({})
  await submit('uma-palavra-longa')
  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({ title: 'Too Many Requests', status: 429 }),
  )
  await userEvent.click(await screen.findByRole('button', { name: 'Enviar outra vez' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Já pediste vários emails.')
})

test.each([
  ['pt-BR', 'pt-BR'],
  ['pt', 'pt'],
  ['es-419', 'es-419'],
  ['pt-PT-u-hc-h12', 'pt-PT'],
  ['C', 'pt-PT'],
  ['', 'pt-PT'],
  ['en-US-x-uma-etiqueta-muito-longa', 'pt-PT'],
])('a browser in "%s" registers with the locale %s', async (language, locale) => {
  const spy = vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
  vi.mocked(apiFetch).mockResolvedValueOnce({})
  await submit('uma-palavra-longa')
  await vi.waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/auth/register', expect.anything()))
  expect(JSON.parse(vi.mocked(apiFetch).mock.calls[0][1]?.body as string).locale).toBe(locale)
  spy.mockRestore()
})
