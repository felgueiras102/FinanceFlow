import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch, ApiError } from '@/lib/api'
import type { Session } from './api'
import { ProfilePage } from './ProfilePage'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

const ME = {
  id: 'u1',
  email: 'ana.silva@example.test',
  emailVerified: true,
  timezone: 'Europe/Lisbon',
  locale: 'pt-PT',
  baseCurrency: 'EUR',
  createdAt: '2025-01-15T10:00:00+00:00',
  canChangeBaseCurrency: false,
}

const CHROME = 'Chrome em Windows'
const SAFARI = 'Safari em iOS'

let me: typeof ME
let sessions: Session[]
/** O que a API responde a cada pedido; por omissão, o que está acima. */
let failures: Record<string, ApiError>

beforeEach(() => {
  me = { ...ME }
  failures = {}
  sessions = [
    {
      id: 's-safari',
      userAgent: SAFARI,
      createdAt: '2026-01-01T10:00:00Z',
      lastSeenAt: '2026-01-02T10:00:00Z',
      current: false,
    },
    {
      id: 's-this',
      userAgent: CHROME,
      createdAt: '2026-01-03T10:00:00Z',
      lastSeenAt: '2026-01-03T10:00:00Z',
      current: true,
    },
  ]
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init = {}) => {
      const failure = failures[`${init.method ?? 'GET'} ${path}`]
      if (failure) throw failure
      if (path === '/me') return me as never
      if (path === '/me/sessions') return sessions as never
      if (init.method === 'DELETE' && path.startsWith('/me/sessions/')) {
        sessions = sessions.filter((s) => s.id !== path.split('/')[3])
        return undefined as never
      }
      if (init.method === 'POST') return {} as never
      throw new Error(`Unexpected request: ${init.method ?? 'GET'} ${path}`)
    })
})

const sessionList = async () =>
  within(
    (await screen.findByRole('heading', { name: 'Sessões ativas' })).closest(
      '[data-slot=card]',
    ) as HTMLElement,
  )

test('lists the sessions, this one first, and this one cannot be ended', async () => {
  renderWithProviders(<ProfilePage />, '/profile')
  const list = await sessionList()

  const items = await list.findAllByRole('listitem')
  expect(items.map((item) => item.textContent)).toEqual([
    expect.stringMatching(/^Chrome · WindowsIniciada .*Esta sessão$/),
    expect.stringMatching(/^Safari · iOSÚltimo acesso .*Terminar$/),
  ])
  expect(list.getAllByRole('button', { name: /^Terminar/ })).toHaveLength(1)
})

test('ending a session updates the list without reloading the page', async () => {
  renderWithProviders(<ProfilePage />, '/profile')
  const list = await sessionList()

  await userEvent.click(
    await list.findByRole('button', { name: 'Terminar a sessão em Safari · iOS' }),
  )
  await waitFor(() => expect(list.queryByText('Safari · iOS')).not.toBeInTheDocument())
  expect(list.getByText('Chrome · Windows')).toBeInTheDocument()
  expect(apiFetch).toHaveBeenCalledWith('/me/sessions/s-safari', { method: 'DELETE' })
})

test('a session that had already ended (404) just leaves the list', async () => {
  failures['DELETE /me/sessions/s-safari'] = new ApiError({ title: 'Not Found', status: 404 })
  renderWithProviders(<ProfilePage />, '/profile')
  const list = await sessionList()
  sessions = sessions.filter((s) => s.id !== 's-safari') // terminou noutro sítio

  await userEvent.click(
    await list.findByRole('button', { name: 'Terminar a sessão em Safari · iOS' }),
  )
  await waitFor(() => expect(list.queryByText('Safari · iOS')).not.toBeInTheDocument())
})

test('shows the current preferences, with a link to change them', async () => {
  renderWithProviders(<ProfilePage />, '/profile')
  const card = within(
    (await screen.findByRole('heading', { name: 'Preferências atuais' })).closest(
      '[data-slot=card]',
    ) as HTMLElement,
  )
  expect(card.getByText('Português (Portugal)')).toBeInTheDocument()
  expect(card.getByText('Europe/Lisbon')).toBeInTheDocument()
  expect(card.getByText('EUR · Euro (€)')).toBeInTheDocument()
  expect(card.getByRole('link', { name: 'Definições' })).toHaveAttribute('href', '/settings')
})

test('asks for the link to change the password and says where it went', async () => {
  renderWithProviders(<ProfilePage />, '/profile')
  await userEvent.click(await screen.findByRole('button', { name: 'Enviar link para mudar' }))

  expect(await screen.findByText('Enviámos um link para ana.silva@example.test.')).toHaveAttribute(
    'role',
    'status',
  )
  expect(apiFetch).toHaveBeenCalledWith('/auth/password-reset/request', {
    method: 'POST',
    body: JSON.stringify({ email: 'ana.silva@example.test' }),
  })
  expect(screen.queryByRole('button', { name: 'Enviar link para mudar' })).not.toBeInTheDocument()
})

test('an unverified email can ask for the link again', async () => {
  me.emailVerified = false
  renderWithProviders(<ProfilePage />, '/profile')
  expect(await screen.findByText('Email por verificar')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Enviar link outra vez' }))
  expect(await screen.findByRole('button', { name: 'Link enviado' })).toBeDisabled()
  expect(apiFetch).toHaveBeenCalledWith('/auth/verify-email/resend', { method: 'POST' })
})

test('too many verification links say how long to wait', async () => {
  me.emailVerified = false
  failures['POST /auth/verify-email/resend'] = new ApiError(
    { title: 'Too Many Requests', status: 429 },
    600,
  )
  renderWithProviders(<ProfilePage />, '/profile')

  await userEvent.click(await screen.findByRole('button', { name: 'Enviar link outra vez' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Já enviámos vários links. Podes tentar outra vez dentro de 10 minutos.',
  )
})

test('a verified email has nothing to resend', async () => {
  renderWithProviders(<ProfilePage />, '/profile')
  expect(await screen.findByText('Email verificado')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Enviar link outra vez' })).not.toBeInTheDocument()
})
