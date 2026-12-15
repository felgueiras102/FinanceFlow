import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, ApiError } from '@/lib/api'
import { LoginPage } from './LoginPage'
import { RequireAuth } from './RequireAuth'
import { UserMenu } from './UserMenu'
import { renderWithProviders } from './test-utils'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
  refreshCsrfToken: vi.fn().mockResolvedValue(undefined),
}))

beforeEach(() => {
  vi.mocked(apiFetch).mockReset()
})

async function submitCredentials() {
  await userEvent.type(await screen.findByLabelText('Email'), 'ana@example.test')
  await userEvent.type(screen.getByLabelText('Palavra-passe'), 'qualquer-coisa')
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
}

test('validates fields before calling the API', async () => {
  renderWithProviders(<LoginPage />)
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

  expect(await screen.findByText('Email inválido.')).toBeInTheDocument()
  expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Email inválido.')
  expect(apiFetch).not.toHaveBeenCalled()
})

test.each([
  [401, 'Email ou palavra-passe inválidos.'],
  [429, 'Demasiadas tentativas. Espera uns minutos e tenta outra vez.'],
  [500, 'Não foi possível entrar. Tenta novamente.'],
])('explains a %i from the API', async (status, message) => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Error', status }))
  renderWithProviders(<LoginPage />)
  await submitCredentials()

  expect(await screen.findByRole('alert')).toHaveTextContent(message)
})

test('redirects to login, enters the private page and logs out', async () => {
  let loggedIn = false
  vi.mocked(apiFetch).mockImplementation((path) => {
    if (path === '/auth/login') loggedIn = true
    if (path === '/auth/logout') loggedIn = false
    if (path === '/me' && !loggedIn) {
      return Promise.reject(new ApiError({ title: 'Unauthorized', status: 401 }))
    }
    return Promise.resolve({ email: 'ana@example.test' })
  })
  renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/private" element={<UserMenu />} />
      </Route>
    </Routes>,
    '/private',
  )
  await submitCredentials()

  await userEvent.click(await screen.findByRole('button', { name: 'ana@example.test' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Terminar sessão' }))
  expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
})

test('does not treat an API failure as a logged out session', async () => {
  vi.mocked(apiFetch).mockRejectedValue(new ApiError({ title: 'Error', status: 500 }))
  renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<RequireAuth />} />
    </Routes>,
  )

  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar a sessão.')
})
