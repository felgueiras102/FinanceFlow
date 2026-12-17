import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Account } from '@/features/accounts/types'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch } from '@/lib/api'
import { money } from '@/lib/format'
import { TransfersPage } from './TransfersPage'
import { fromCents, toCents, type Transfer } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

const account = (id: string, name: string, balance: string, archived = false): Account => ({
  id,
  name,
  type: 'CHECKING',
  openingBalance: balance,
  openingDate: '2026-01-01',
  currency: 'EUR',
  archived,
  balance,
})

const transfer = (id: string, rest: Partial<Transfer> = {}): Transfer => ({
  id,
  fromAccountId: 'a1',
  toAccountId: 'a2',
  amount: '100.00',
  currency: 'EUR',
  date: '2026-03-10',
  description: id,
  status: 'CONFIRMED',
  reversalOfId: null,
  legs: [],
  ...rest,
})

let accounts: Account[]
let transfers: Transfer[]

const move = (from: string, to: string, amount: string) => {
  const delta = (a: Account, cents: number) => ({
    ...a,
    balance: String(fromCents(toCents(a.balance) + cents)),
  })
  accounts = accounts.map((a) =>
    a.id === from ? delta(a, -toCents(amount)) : a.id === to ? delta(a, toCents(amount)) : a,
  )
}

/** API em memória: guarda as alterações para a lista seguinte já as trazer. */
function fakeApi(path: string, init: RequestInit = {}): unknown {
  if (path === '/me') return { timezone: 'Europe/Lisbon', locale: 'pt-PT', baseCurrency: 'EUR' }
  if (path === '/accounts?includeArchived=true') return accounts
  if (!init.method && path.startsWith('/transfers?')) {
    return { items: transfers, page: 1, limit: 25, total: transfers.length }
  }
  const body = init.body ? JSON.parse(init.body as string) : {}
  const id = path.split('/')[2]
  if (path === '/transfers') {
    transfers = [transfer('new', body), ...transfers]
    move(body.fromAccountId, body.toAccountId, body.amount)
  } else if (init.method === 'PATCH') {
    transfers = transfers.map((t) => (t.id === id ? { ...t, ...body } : t))
  } else if (path.endsWith('/reversal')) {
    const original = transfers.find((t) => t.id === id)!
    transfers = [
      transfer('r', {
        fromAccountId: original.toAccountId,
        toAccountId: original.fromAccountId,
        description: `Estorno: ${original.description}`,
        reversalOfId: id,
      }),
      ...transfers.map((t) => (t.id === id ? { ...t, status: 'REVERSED' as const } : t)),
    ]
  } else {
    throw new Error(`Unexpected request: ${init.method} ${path}`)
  }
  return transfers[0]
}

const calls = (method: string) =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === method)
    .map(([path, init]) => [path, init?.body ? JSON.parse(init.body as string) : undefined])

// o Testing Library troca os espaços especiais do Intl por espaços normais
const eur = (value: string) => money(value, 'pt-PT', 'EUR').replace(/\s/g, ' ')

const row = async (name: RegExp) => within(await screen.findByRole('row', { name }))

beforeEach(() => {
  accounts = [
    account('a1', 'Conta à ordem', '1000.00'),
    account('a2', 'Poupança', '0.00'),
    account('a3', 'Antiga', '5.00', true),
  ]
  transfers = [transfer('Poupança mensal')]
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => fakeApi(path, init) as never)
})

test('lists the transfers with the account names under the Accounts breadcrumb', async () => {
  transfers = [transfer('Antiga para poupança', { fromAccountId: 'a3', status: 'REVERSED' })]
  renderWithProviders(<TransfersPage />, '/transfers')

  expect(screen.getByRole('link', { name: 'Contas' })).toHaveAttribute('href', '/accounts')
  const reversed = await row(/Antiga para poupança/)
  expect(await reversed.findByText('Antiga')).toBeInTheDocument()
  expect(reversed.getByText('Estornada')).toBeInTheDocument()
  expect(reversed.getByText(eur('100'))).toHaveClass('line-through')
  expect(reversed.queryByRole('button')).toBeNull()
})

test('creates a transfer: the origin is not a destination and the balances are previewed', async () => {
  transfers = []
  renderWithProviders(<TransfersPage />, '/transfers')
  expect(await screen.findByText('Ainda não fizeste transferências')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Nova transferência' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova transferência' }))

  await userEvent.click(dialog.getByRole('button', { name: 'Transferir' }))
  expect(await dialog.findByText('Escolhe a conta de origem')).toBeInTheDocument()
  expect(calls('POST')).toEqual([])

  await userEvent.click(dialog.getByRole('combobox', { name: 'De' }))
  // só as contas ativas, com o saldo
  expect(screen.queryByRole('option', { name: /Antiga/ })).toBeNull()
  await userEvent.click(
    await screen.findByRole('option', { name: /^Conta à ordem — 1\s000,00\s€$/ }),
  )
  await userEvent.click(dialog.getByRole('combobox', { name: 'Para' }))
  expect(screen.queryByRole('option', { name: /Conta à ordem/ })).toBeNull()
  await userEvent.click(await screen.findByRole('option', { name: /^Poupança — 0,00\s€$/ }))
  await userEvent.type(dialog.getByLabelText('Montante'), '250,5')

  const preview = within(dialog.getByRole('region', { name: 'Saldos depois da transferência' }))
  expect(preview.getByText(eur('1000')).closest('dd')).toHaveTextContent(
    `${eur('1000')}passa a${eur('749.5')}`,
  )
  expect(preview.getByText(eur('0')).closest('dd')).toHaveTextContent(
    `${eur('0')}passa a${eur('250.5')}`,
  )

  await userEvent.type(dialog.getByLabelText('Descrição'), 'Férias')
  const accountRequests = () =>
    vi.mocked(apiFetch).mock.calls.filter(([path]) => path === '/accounts?includeArchived=true')
      .length
  const before = accountRequests()
  await userEvent.click(dialog.getByRole('button', { name: 'Transferir' }))

  expect(await row(/Férias/)).toBeTruthy()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(calls('POST')).toEqual([
    [
      '/transfers',
      {
        fromAccountId: 'a1',
        toAccountId: 'a2',
        amount: '250.5',
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        description: 'Férias',
      },
    ],
  ])
  // os saldos das contas e as transações voltam a ser pedidos
  await waitFor(() => expect(accountRequests()).toBeGreaterThan(before))
})

test('edits only what changed, with the accounts locked', async () => {
  renderWithProviders(<TransfersPage />, '/transfers')
  const edit = (await row(/Poupança mensal/)).getByRole('button', {
    name: 'Editar: Conta à ordem → Poupança',
  })
  await userEvent.click(edit)
  const dialog = within(await screen.findByRole('dialog', { name: 'Editar transferência' }))
  expect(dialog.getByLabelText('De')).toBeDisabled()
  expect(dialog.getByLabelText('De')).toHaveValue('Conta à ordem')
  expect(dialog.getByLabelText('Para')).toHaveValue('Poupança')
  expect(dialog.getByLabelText('Montante')).toHaveValue('100,00')

  // o mesmo valor escrito de outra forma não é uma alteração
  await userEvent.clear(dialog.getByLabelText('Montante'))
  await userEvent.type(dialog.getByLabelText('Montante'), '100')
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls('PATCH')).toEqual([])

  await userEvent.click(edit)
  const again = within(await screen.findByRole('dialog', { name: 'Editar transferência' }))
  await userEvent.clear(again.getByLabelText('Montante'))
  await userEvent.type(again.getByLabelText('Montante'), '80')
  await userEvent.click(again.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls('PATCH')).toEqual([['/transfers/Poupança mensal', { amount: '80' }]])
  await waitFor(() => expect(edit).toHaveFocus())
})

test('reverses after confirmation; neither transfer can be changed again', async () => {
  renderWithProviders(<TransfersPage />, '/transfers')
  await userEvent.click(
    (await row(/Poupança mensal/)).getByRole('button', {
      name: 'Estornar: Conta à ordem → Poupança',
    }),
  )
  const dialog = within(
    await screen.findByRole('alertdialog', { name: 'Estornar esta transferência?' }),
  )
  expect(calls('POST')).toEqual([])
  await userEvent.click(dialog.getByRole('button', { name: 'Estornar' }))

  const reversal = await row(/Estorno: Poupança mensal/)
  expect(reversal.getByText('Estorno')).toBeInTheDocument()
  const original = await row(/^.*Poupança mensal.*Estornada/)
  expect(original.getByText('Poupança mensal')).toHaveClass('line-through')
  expect(screen.queryByRole('button', { name: /^(Editar|Estornar)/ })).toBeNull()
  expect(calls('POST')).toEqual([['/transfers/Poupança mensal/reversal', undefined]])
})
