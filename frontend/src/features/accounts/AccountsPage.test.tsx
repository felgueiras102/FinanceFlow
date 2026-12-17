import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch, ApiError } from '@/lib/api'
import { money } from '@/lib/format'
import { AccountsPage } from './AccountsPage'
import type { Account } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

const account = (id: string, name: string, archived = false): Account => ({
  id,
  name,
  type: 'CHECKING',
  openingBalance: '0.00',
  openingDate: '2026-01-01',
  currency: 'EUR',
  archived,
  balance: '0.00',
})

let accounts: Account[]

/** API em memória: guarda as alterações para a lista seguinte já as trazer. */
function fakeApi(path: string, init: RequestInit = {}): unknown {
  if (path === '/me') return { timezone: 'Europe/Lisbon', baseCurrency: 'EUR' }
  if (path === '/accounts?includeArchived=true') return accounts
  if (path.startsWith('/transfers?')) return { items: [], page: 1, limit: 3, total: 0 }
  const body = init.body ? JSON.parse(init.body as string) : {}
  const id = path.split('/')[2]
  if (init.method === 'POST' && path === '/accounts') {
    accounts = [...accounts, { ...account('new', ''), ...body }]
  } else if (init.method === 'PATCH') {
    accounts = accounts.map((a) => (a.id === id ? { ...a, ...body } : a))
  } else if (path.endsWith('/archive')) {
    accounts = accounts.map((a) => (a.id === id ? { ...a, archived: true } : a))
  } else {
    throw new Error(`Unexpected request: ${init.method} ${path}`)
  }
  return undefined
}

const calls = (method: string) =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === method)
    .map(([path, init]) => [path, init?.body ? JSON.parse(init.body as string) : undefined])

async function openMenu(name: string, item: string) {
  await userEvent.click(await screen.findByRole('button', { name: `Ações de ${name}` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: item }))
}

beforeEach(() => {
  accounts = []
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => fakeApi(path, init) as never)
})

test('creates the first account and updates the list', async () => {
  renderWithProviders(<AccountsPage />)
  expect(await screen.findByText('Ainda não tens contas')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Nova conta' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova conta' }))
  expect(dialog.getByLabelText('Moeda')).toBeDisabled()
  await waitFor(() => expect(dialog.getByLabelText('Moeda')).toHaveValue('EUR'))
  await userEvent.click(dialog.getByRole('button', { name: 'Criar conta' }))
  expect(await dialog.findByText('Indica um nome.')).toBeInTheDocument()
  expect(calls('POST')).toEqual([])

  await userEvent.type(dialog.getByLabelText('Nome'), 'Conta à ordem')
  await userEvent.clear(dialog.getByLabelText('Saldo inicial'))
  await userEvent.type(dialog.getByLabelText('Saldo inicial'), '1250,50')
  await userEvent.clear(dialog.getByLabelText('Data de abertura'))
  await userEvent.type(dialog.getByLabelText('Data de abertura'), '2026-01-01')
  await userEvent.click(dialog.getByRole('button', { name: 'Criar conta' }))

  expect(await screen.findByRole('listitem')).toHaveTextContent('Conta à ordemÀ ordem')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText('1 conta ativa')).toBeInTheDocument()
  expect(calls('POST')).toEqual([
    [
      '/accounts',
      {
        name: 'Conta à ordem',
        type: 'CHECKING',
        openingBalance: '1250.50',
        openingDate: '2026-01-01',
      },
    ],
  ])
})

test('edits only the name and the type', async () => {
  accounts = [account('a', 'Antiga')]
  renderWithProviders(<AccountsPage />)
  await openMenu('Antiga', 'Editar')

  const name = await screen.findByLabelText('Nome')
  expect(screen.queryByLabelText('Saldo inicial')).not.toBeInTheDocument()
  await userEvent.clear(name)
  await userEvent.type(name, 'Nova')
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

  expect(await screen.findByRole('heading', { name: 'Nova' })).toBeInTheDocument()
  expect(calls('PATCH')).toEqual([['/accounts/a', { name: 'Nova', type: 'CHECKING' }]])
})

test('archives after confirmation and shows archived accounts on demand', async () => {
  accounts = [account('b', 'Velha'), account('a', 'Principal')]
  renderWithProviders(<AccountsPage />)

  await openMenu('Velha', 'Arquivar')
  await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
  expect(calls('POST')).toEqual([])
  await waitFor(() => expect(screen.getByRole('button', { name: 'Ações de Velha' })).toHaveFocus())

  await openMenu('Velha', 'Arquivar')
  const dialog = within(await screen.findByRole('alertdialog', { name: 'Arquivar a conta Velha?' }))
  await userEvent.click(dialog.getByRole('button', { name: 'Arquivar' }))

  expect(await screen.findByText('1 conta ativa e 1 arquivada')).toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(1)

  await userEvent.click(screen.getByRole('switch', { name: 'Mostrar arquivadas' }))
  expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('Arquivada')
  await userEvent.click(screen.getByRole('button', { name: 'Ações de Velha' }))
  expect(await screen.findByRole('menuitem', { name: 'Editar' })).toBeInTheDocument()
  expect(screen.queryByRole('menuitem', { name: 'Arquivar' })).not.toBeInTheDocument()
})

test('keeps the dialog open and shows the errors of the API', async () => {
  accounts = [account('a', 'Conta')]
  renderWithProviders(<AccountsPage />)
  await openMenu('Conta', 'Editar')
  await screen.findByLabelText('Nome')

  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({ title: 'Error', status: 422, errors: { name: ['Nome recusado.'] } }),
  )
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(await screen.findByText('Nome recusado.')).toBeInTheDocument()

  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Error', status: 500 }))
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(await screen.findByText('Ocorreu um erro. Tenta novamente.')).toBeInTheDocument()
})

test('shows the loading state and recovers from an error', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Error', status: 500 }))
  // o primeiro pedido é o da lista: o da sessão só acontece com o diálogo aberto
  renderWithProviders(<AccountsPage />)
  expect(screen.getByRole('status')).toHaveTextContent('A carregar…')

  await userEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }))
  expect(await screen.findByText('Ainda não tens contas')).toBeInTheDocument()
})

test('closing the new account dialog returns the focus to the button that opened it', async () => {
  accounts = [account('1', 'Carteira')]
  renderWithProviders(<AccountsPage />)
  const button = await screen.findByRole('button', { name: 'Nova conta' })
  await userEvent.click(button)
  await screen.findByRole('dialog', { name: 'Nova conta' })
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(button).toHaveFocus())
})

test('explains what archiving changes only while archived accounts are shown', async () => {
  accounts = [account('1', 'Carteira'), account('2', 'Conta antiga', true)]
  renderWithProviders(<AccountsPage />)
  const toggle = await screen.findByRole('switch', { name: 'Mostrar arquivadas' })
  const note = { name: 'O que muda numa conta arquivada' }
  expect(screen.queryByRole('heading', note)).not.toBeInTheDocument()
  await userEvent.click(toggle)
  expect(screen.getByRole('heading', note)).toBeInTheDocument()
})

test('shows each balance and the net worth, and both balances update after a transfer', async () => {
  // o Testing Library troca os espaços especiais do Intl por espaços normais
  const eur = (value: string) => money(value, 'pt-PT', 'EUR').replace(/\s/g, ' ')
  accounts = [
    { ...account('a', 'Conta à ordem'), balance: '1000.00' },
    { ...account('b', 'Cartão'), type: 'CREDIT_CARD', balance: '-250.50' },
  ]
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path !== '/transfers' || init?.method !== 'POST') return fakeApi(path, init) as never
    const { fromAccountId, toAccountId, amount } = JSON.parse(init.body as string)
    const shift = (a: Account) =>
      a.id === fromAccountId || a.id === toAccountId
        ? {
            ...a,
            balance: String(Number(a.balance) + (a.id === toAccountId ? 1 : -1) * Number(amount)),
          }
        : a
    accounts = accounts.map(shift)
    return {} as never
  })
  renderWithProviders(<AccountsPage />)

  const card = (name: string) => screen.getByRole('heading', { name }).closest('li')!
  await screen.findByRole('heading', { name: 'Cartão' })
  expect(card('Cartão')).toHaveTextContent(`Saldo: ${eur('-250.5')}`)
  expect(within(card('Cartão')).getByText(eur('-250.5'))).toHaveClass('text-erro-texto')
  expect(await screen.findByText(eur('749.5'))).toBeInTheDocument() // património líquido
  expect(await screen.findByText('Ainda não fizeste transferências.')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Transferir entre contas' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova transferência' }))
  await userEvent.click(dialog.getByRole('combobox', { name: 'De' }))
  await userEvent.click(await screen.findByRole('option', { name: new RegExp('^Conta à ordem') }))
  await userEvent.click(dialog.getByRole('combobox', { name: 'Para' }))
  await userEvent.click(await screen.findByRole('option', { name: new RegExp('^Cartão') }))
  await userEvent.type(dialog.getByLabelText('Montante'), '250,50')
  await userEvent.click(dialog.getByRole('button', { name: 'Transferir' }))

  // sem recarregar a página
  await waitFor(() => expect(card('Conta à ordem')).toHaveTextContent(`Saldo: ${eur('749.5')}`))
  expect(card('Cartão')).toHaveTextContent(`Saldo: ${eur('0')}`)
  expect(screen.getAllByText(eur('749.5'))).toHaveLength(2) // o total não muda
})
