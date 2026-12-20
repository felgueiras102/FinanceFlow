import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiDownload, apiFetch, ApiError } from '@/lib/api'
import { ProfilePage } from './ProfilePage'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
  apiDownload: vi.fn(),
}))

let emailVerified: boolean

beforeEach(() => {
  emailVerified = true
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path) => {
      if (path === '/me') {
        return {
          id: 'u1',
          email: 'ana.silva@example.test',
          emailVerified,
          timezone: 'Europe/Lisbon',
          locale: 'pt-PT',
          baseCurrency: 'EUR',
          createdAt: '2025-01-15T10:00:00+00:00',
        } as never
      }
      if (path === '/me/sessions') return [] as never
      throw new Error(`Unexpected request: ${path}`)
    })
  vi.mocked(apiDownload).mockReset().mockResolvedValue('financeflow-export-2026-12-19.json')
})

const exportButton = () => screen.getByRole('button', { name: 'Exportar os meus dados' })

test('the profile shows the account and its verified email', async () => {
  renderWithProviders(<ProfilePage />, '/profile')
  expect(await screen.findByText('ana.silva@example.test')).toBeInTheDocument()
  expect(screen.getByText('Email verificado')).toBeInTheDocument()
  expect(screen.getByText('Conta criada em janeiro de 2025')).toBeInTheDocument()
})

test('downloads the data as JSON, or as CSV', async () => {
  renderWithProviders(<ProfilePage />, '/profile')
  await screen.findByText('Email verificado')
  await userEvent.click(exportButton())
  await waitFor(() =>
    expect(apiDownload).toHaveBeenCalledWith(
      '/me/export?format=json',
      { method: 'POST' },
      'financeflow-export.json',
    ),
  )

  await userEvent.click(screen.getByRole('radio', { name: 'CSV (ZIP)' }))
  await userEvent.click(exportButton())
  await waitFor(() =>
    expect(apiDownload).toHaveBeenLastCalledWith(
      '/me/export?format=csv',
      { method: 'POST' },
      'financeflow-export.zip',
    ),
  )
})

test('without a verified email the button is disabled and says why', async () => {
  emailVerified = false
  renderWithProviders(<ProfilePage />, '/profile')
  expect(await screen.findByText('Email por verificar')).toBeInTheDocument()
  expect(exportButton()).toBeDisabled()
  expect(exportButton()).toHaveAccessibleDescription(
    'Confirma o teu email para exportares: enviámos um link para ana.silva@example.test.',
  )
})

test('too many exports in an hour are explained', async () => {
  vi.mocked(apiDownload).mockRejectedValue(
    new ApiError({ title: 'Too Many Requests', status: 429 }),
  )
  renderWithProviders(<ProfilePage />, '/profile')
  await screen.findByText('Email verificado')
  await userEvent.click(exportButton())
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Já exportaste várias vezes na última hora. Tenta mais tarde.',
  )
  expect(exportButton()).toBeEnabled()
})

test.each([
  ['EMAIL_NOT_VERIFIED', 'Confirma o teu email antes de exportares os teus dados.'],
  ['CSRF_INVALID', 'A tua sessão expirou. Recarrega a página e tenta de novo.'],
])('a 403 with %s says what to do', async (code, message) => {
  vi.mocked(apiDownload).mockRejectedValue(new ApiError({ title: 'Forbidden', status: 403, code }))
  renderWithProviders(<ProfilePage />, '/profile')
  await screen.findByText('Email verificado')
  await userEvent.click(exportButton())
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
})
