import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router'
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
  sessionStorage.clear()
})

function LocationProbe() {
  const { pathname, search } = useLocation()
  return <p data-testid="location">{pathname + search}</p>
}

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
  ['stays signed in by default', true],
  ['can ask not to stay signed in', false],
])('%s', async (_name, rememberMe) => {
  vi.mocked(apiFetch).mockResolvedValue({})
  renderWithProviders(<LoginPage />)
  const checkbox = screen.getByRole('checkbox', { name: 'Manter sessão iniciada' })
  expect(checkbox).toBeChecked()
  if (!rememberMe) await userEvent.click(checkbox)
  await submitCredentials()

  await vi.waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/auth/login', expect.anything()))
  const [, init] = vi.mocked(apiFetch).mock.calls.find(([path]) => path === '/auth/login')!
  expect(JSON.parse(init?.body as string)).toEqual({
    email: 'ana@example.test',
    password: 'qualquer-coisa',
    rememberMe,
  })
})

test.each([
  [
    401,
    'Email ou palavra-passe inválidos. Se acabaste de criar a conta, abre primeiro o link que te enviámos por email.',
  ],
  [429, 'Houve demasiadas tentativasEspera alguns minutos e tenta outra vez.'],
  [500, 'Não foi possível entrar. Tenta novamente.'],
])('explains a %i from the API', async (status, message) => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Error', status }))
  renderWithProviders(<LoginPage />)
  await submitCredentials()

  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  // sem Retry-After não se sabe quanto esperar: o formulário continua ativo
  expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
})

test('after too many attempts, says how long to wait and locks the form until then', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({ title: 'Too Many Requests', status: 429 }, 840),
  )
  renderWithProviders(<LoginPage />)
  await submitCredentials()

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Houve demasiadas tentativasPodes tentar outra vez dentro de 14 minutos.',
  )
  expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()
  expect(screen.getByLabelText('Email')).toBeDisabled()
  expect(screen.getByLabelText('Palavra-passe')).toBeDisabled()
})

test('the lock ends when the wait is over', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    vi.mocked(apiFetch).mockRejectedValueOnce(
      new ApiError({ title: 'Too Many Requests', status: 429 }, 60),
    )
    renderWithProviders(<LoginPage />)
    await submitCredentials()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()

    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})

test('after the session ended, explains why and goes back to the same page', async () => {
  sessionStorage.setItem('expired-from', '/reports?from=2026-01-01&to=2026-03-31')
  vi.mocked(apiFetch).mockResolvedValue({ email: 'ana@example.test' })
  renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/reports" element={<LocationProbe />} />
    </Routes>,
    '/login?expired=1',
  )

  expect(screen.getByRole('status')).toHaveTextContent(
    'A tua sessão terminouEstiveste algum tempo sem atividade. Entra outra vez para continuares.',
  )
  await submitCredentials()
  expect(await screen.findByTestId('location')).toHaveTextContent(
    '/reports?from=2026-01-01&to=2026-03-31',
  )
  expect(sessionStorage.getItem('expired-from')).toBeNull()
})

test('a wrong password does not say that the session ended', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Unauthorized', status: 401 }))
  renderWithProviders(<LoginPage />)
  await submitCredentials()

  expect(await screen.findByRole('alert')).toHaveTextContent('Email ou palavra-passe inválidos.')
  expect(screen.queryByText('A tua sessão terminou')).not.toBeInTheDocument()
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

  await userEvent.click(await screen.findByRole('button', { name: /ana@example\.test/ }))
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
