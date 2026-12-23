import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch } from '@/lib/api'
import { AppLayout } from './AppLayout'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

const desktopWidth = window.innerWidth

beforeEach(() => {
  localStorage.clear()
  vi.mocked(apiFetch).mockResolvedValue({ email: 'ana.silva@example.test' })
})

afterEach(() => {
  window.innerWidth = desktopWidth
  document.documentElement.classList.remove('dark')
})

function renderLayout(url: string) {
  renderWithProviders(
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="*" element={<h1>Página</h1>} />
      </Route>
    </Routes>,
    url,
  )
}

test.each([
  ['/', 'Painel'],
  ['/transactions', 'Transações'],
  ['/accounts', 'Contas'],
  ['/accounts/1', 'Contas'],
  ['/transfers', 'Contas'],
  ['/reports', 'Relatórios'],
])('on %s the current entry is %s', (url, label) => {
  renderLayout(url)
  const nav = within(screen.getByRole('navigation', { name: 'Principal' }))
  const current = nav.getAllByRole('link').filter((link) => link.hasAttribute('aria-current'))
  expect(current.map((link) => link.textContent)).toEqual([label])
})

test('the data pages are in their own labelled group', () => {
  renderLayout('/')
  const data = within(screen.getByRole('list', { name: 'Dados' }))
  expect(data.getAllByRole('link').map((link) => link.textContent)).toEqual([
    'Importar CSV',
    'Relatórios',
    'Definições',
  ])
})

test('only the period goes along, and only to the pages that use it', () => {
  renderLayout('/accounts?from=2026-03-01&to=2026-03-31&q=super')
  expect(screen.getByRole('link', { name: 'Painel' })).toHaveAttribute(
    'href',
    '/?from=2026-03-01&to=2026-03-31',
  )
  expect(screen.getByRole('link', { name: 'Transações' })).toHaveAttribute(
    'href',
    '/transactions?from=2026-03-01&to=2026-03-31',
  )
  expect(screen.getByRole('link', { name: 'Relatórios' })).toHaveAttribute(
    'href',
    '/reports?from=2026-03-01&to=2026-03-31',
  )
  expect(screen.getByRole('link', { name: 'Contas' })).toHaveAttribute('href', '/accounts')
})

test('on mobile the menu opens over the page and closes after choosing one', async () => {
  window.innerWidth = 375
  renderLayout('/')
  const trigger = screen.getByRole('button', { name: 'Abrir menu' })
  const header = within(screen.getByRole('banner'))
  expect(header.getByText('Painel')).toBeInTheDocument()
  expect(await header.findByRole('button', { name: 'ana.silva@example.test' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Contas' })).not.toBeInTheDocument()

  await userEvent.click(trigger)
  await screen.findByRole('dialog', { name: 'Menu' })
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(trigger).toHaveFocus())

  await userEvent.click(trigger)
  await userEvent.click(await screen.findByRole('link', { name: 'Contas' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('on mobile the header names the import wizard', () => {
  window.innerWidth = 375
  renderLayout('/imports/new')
  expect(within(screen.getByRole('banner')).getByText('Importar extrato')).toBeInTheDocument()
})

test('the user menu changes the theme', async () => {
  renderLayout('/')
  await userEvent.click(await screen.findByRole('button', { name: /ana\.silva@example\.test/ }))
  expect(await screen.findByRole('menuitemradio', { name: 'Claro' })).toBeChecked()

  await userEvent.click(screen.getByRole('menuitemradio', { name: 'Escuro' }))
  expect(document.documentElement).toHaveClass('dark')
})
