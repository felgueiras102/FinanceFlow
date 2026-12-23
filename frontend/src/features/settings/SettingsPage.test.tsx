import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, Navigate, RouterProvider, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, ApiError } from '@/lib/api'
import { useFormat } from '@/lib/useFormat'
import { ThemeProvider } from '@/lib/ThemeProvider'
import { SettingsPage } from './SettingsPage'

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
  canChangeBaseCurrency: true,
}

let me: typeof ME
let patchFailure: ApiError | null

beforeEach(() => {
  me = { ...ME }
  patchFailure = null
  localStorage.clear()
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init = {}) => {
      if (path === '/me' && init.method === 'PATCH') {
        if (patchFailure) throw patchFailure
        me = { ...me, ...JSON.parse(init.body as string) }
        return me as never
      }
      if (path === '/me') return me as never
      if (path.startsWith('/categories')) return [] as never
      throw new Error(`Unexpected request: ${init.method ?? 'GET'} ${path}`)
    })
})

afterEach(() => {
  document.documentElement.classList.remove('dark')
})

/** Um montante formatado noutro sítio da app: muda quando o idioma muda. */
function Elsewhere() {
  const { money } = useFormat()
  return <p data-testid="elsewhere">{money('1234.56')}</p>
}

function Where() {
  const { pathname, hash } = useLocation()
  return <p data-testid="where">{pathname + hash}</p>
}

function renderSettings(url = '/settings') {
  const router = createMemoryRouter(
    [
      {
        path: '/settings',
        element: (
          <>
            <SettingsPage />
            <Elsewhere />
            <Where />
          </>
        ),
      },
      { path: '/categories', element: <Navigate to="/settings#categorias" replace /> },
      { path: '/transactions', element: <h1>Transações</h1> },
    ],
    { initialEntries: [url] },
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  )
  return router
}

const save = () => screen.getByRole('button', { name: 'Guardar definições' })
const example = () => screen.getByText('Exemplo').parentElement as HTMLElement

async function choose(label: string, option: string) {
  await userEvent.click(await screen.findByRole('combobox', { name: label }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

const patches = () =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === 'PATCH')
    .map(([path, init]) => [path, JSON.parse(init?.body as string)])

test('shows the region of the profile, with a live example', async () => {
  renderSettings()
  expect(await screen.findByRole('combobox', { name: 'Idioma e formatos' })).toHaveTextContent(
    'Português (Portugal)',
  )
  expect(screen.getByRole('combobox', { name: 'Fuso horário' })).toHaveTextContent('Europe/Lisbon')
  expect(screen.getByRole('combobox', { name: 'Moeda base' })).toHaveTextContent('EUR · Euro (€)')
  expect(example().textContent?.replace(/\s/g, ' ')).toBe('Exemplo31/03/2026 · 1 234,56 €')
  expect(save()).toBeDisabled()
})

test('sends only what changed, and the new formats apply to the whole app', async () => {
  renderSettings()
  await choose('Idioma e formatos', 'English (United States)')

  // o exemplo muda antes de guardar; o resto da app ainda não
  expect(example()).toHaveTextContent('03/31/2026 · €1,234.56')
  expect(screen.getByTestId('elsewhere').textContent?.replace(/\s/g, ' ')).toBe('1 234,56 €')

  await userEvent.click(save())
  await waitFor(() => expect(patches()).toEqual([['/me', { locale: 'en-US' }]]))
  await waitFor(() => expect(screen.getByTestId('elsewhere')).toHaveTextContent('€1,234.56'))
  await waitFor(() => expect(save()).toBeDisabled())
})

test('the base currency is locked, with the reason, when there is data in it', async () => {
  me.canChangeBaseCurrency = false
  renderSettings()
  // bloqueada: um campo de texto desativado, com cadeado, e não uma lista
  const currency = await screen.findByRole('textbox', { name: 'Moeda base' })
  expect(currency).toHaveValue('EUR · Euro (€)')
  expect(currency).toBeDisabled()
  expect(currency).toHaveAccessibleDescription(
    'Já não pode mudar: tens contas, transações, orçamentos ou objetivos.',
  )
})

test('a value refused by the API shows next to the field', async () => {
  patchFailure = new ApiError({
    title: 'Unprocessable Content',
    status: 422,
    errors: { timezone: ['This value is not a valid timezone.'] },
  })
  renderSettings()
  await choose('Fuso horário', 'Europe/Madrid')
  await userEvent.click(save())

  expect(await screen.findByRole('alert')).toHaveTextContent('Escolhe um fuso horário válido.')
  expect(save()).toBeEnabled()
})

test('the theme applies at once, without saving', async () => {
  renderSettings()
  await userEvent.click(await screen.findByRole('radio', { name: 'Escuro' }))
  expect(document.documentElement).toHaveClass('dark')
  expect(save()).toBeDisabled()
})

test('leaving with unsaved changes asks first', async () => {
  const router = renderSettings()
  await choose('Idioma e formatos', 'English (United Kingdom)')

  await act(() => router.navigate('/transactions'))
  const dialog = await screen.findByRole('alertdialog', { name: 'Tens alterações por guardar' })
  await userEvent.click(within(dialog).getByRole('button', { name: 'Ficar' }))
  expect(screen.getByTestId('where')).toHaveTextContent('/settings')

  await act(() => router.navigate('/transactions'))
  await userEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'Sair sem guardar',
    }),
  )
  expect(await screen.findByRole('heading', { name: 'Transações' })).toBeInTheDocument()
  expect(patches()).toEqual([])
})

test('leaving without changes does not ask', async () => {
  const router = renderSettings()
  await screen.findByRole('combobox', { name: 'Idioma e formatos' })
  await act(() => router.navigate('/transactions'))
  expect(await screen.findByRole('heading', { name: 'Transações' })).toBeInTheDocument()
})

test('the old categories address opens the categories of the settings', async () => {
  renderSettings('/categories')
  expect(await screen.findByRole('heading', { name: 'Categorias' })).toBeInTheDocument()
  expect(screen.getByTestId('where')).toHaveTextContent('/settings#categorias')
})
