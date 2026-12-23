import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { toast } from 'sonner'
import { beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, ApiError } from '@/lib/api'
import { renderWithProviders } from './test-utils'
import { UserMenu } from './UserMenu'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
  refreshCsrfToken: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

let logoutError: ApiError | null

beforeEach(() => {
  logoutError = null
  vi.mocked(toast.error).mockReset()
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path) => {
      if (path === '/me') return { email: 'ana.silva@example.test' } as never
      if (logoutError) throw logoutError
      return undefined as never
    })
})

async function logout() {
  renderWithProviders(
    <Routes>
      <Route path="/" element={<UserMenu />} />
      <Route path="/login" element={<h1>Entrar</h1>} />
    </Routes>,
  )
  await userEvent.click(await screen.findByRole('button', { name: /ana\.silva@example\.test/ }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Terminar sessão' }))
}

test('logs out and goes to the login', async () => {
  await logout()
  expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  expect(apiFetch).toHaveBeenCalledWith('/auth/logout', { method: 'POST' })
})

test.each([
  ['401', new ApiError({ title: 'Unauthorized', status: 401 })],
  ['CSRF_INVALID', new ApiError({ title: 'Forbidden', status: 403, code: 'CSRF_INVALID' })],
])('a session that is already over (%s) also goes to the login', async (_, error) => {
  logoutError = error
  await logout()
  expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  expect(toast.error).not.toHaveBeenCalled()
})

test('another error keeps the person on the page and says so', async () => {
  logoutError = new ApiError({ title: 'Error', status: 500 })
  await logout()
  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith(
      'Não foi possível terminar a sessão. Tenta novamente.',
    ),
  )
  expect(screen.queryByRole('heading', { name: 'Entrar' })).toBeNull()
})
