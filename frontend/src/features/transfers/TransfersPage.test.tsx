import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Account } from '@/features/accounts/types'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch, ApiError } from '@/lib/api'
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
  transactionCount: 0,
  archivedAt: null,
  creditLimit: null,
  creditUsed: null,
  creditAvailable: null,
  allocated: '0.00',
  available: '0.00',
  warning: false,
  institution: null,
  iban: null,
  cardLastDigits: null,
  lastTransactionDate: null,
})

const A1 = '0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01'
const A2 = '0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a02'

const transfer = (id: string, rest: Partial<Transfer> = {}): Transfer => ({
  id,
  fromAccountId: A1,
  toAccountId: A2,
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
    // como a API: os estornos não vêm na lista
    const items = transfers.filter((t) => !t.reversalOfId)
    return { items, page: 1, limit: 25, total: items.length }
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
    account(A1, 'Conta à ordem', '1000.00'),
    account(A2, 'Poupança', '0.00'),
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
  const success = vi.spyOn(toast, 'success')
  transfers = []
  renderWithProviders(<TransfersPage />, '/transfers')
  // por omissão, os últimos 3 meses
  expect(await screen.findByText('Nenhuma transferência com estes filtros')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ver todas as transferências' }))
  expect(await screen.findByText('Ainda não fizeste transferências')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Nova transferência' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova transferência' }))

  await userEvent.click(dialog.getByRole('button', { name: 'Transferir' }))
  expect(await dialog.findByText('Escolhe a conta de origem')).toBeInTheDocument()
  expect(calls('POST')).toEqual([])

  await userEvent.click(dialog.getByRole('combobox', { name: 'De' }))
  // só as contas ativas, pelo nome
  expect(screen.queryByRole('option', { name: /Antiga/ })).toBeNull()
  await userEvent.click(await screen.findByRole('option', { name: 'Conta à ordem' }))
  await userEvent.click(dialog.getByRole('combobox', { name: 'Para' }))
  expect(screen.queryByRole('option', { name: /Conta à ordem/ })).toBeNull()
  await userEvent.click(await screen.findByRole('option', { name: 'Poupança' }))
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
  // já se está na lista: a mensagem não leva o "Ver"
  expect(success).toHaveBeenCalledWith(
    expect.stringMatching(/^Transferência de 250,50\s€ concluída\.$/),
    {},
  )
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(calls('POST')).toEqual([
    [
      '/transfers',
      {
        fromAccountId: A1,
        toAccountId: A2,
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

test('reverses after confirmation; the original shows as reversed and cannot change', async () => {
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

  // o estorno não aparece: a original passa a "Estornada"
  const original = await row(/^.*Poupança mensal.*Estornada/)
  expect(screen.queryByText(/Estorno:/)).toBeNull()
  expect(original.getByText('Poupança mensal')).toHaveClass('line-through')
  expect(screen.queryByRole('button', { name: /^(Editar|Estornar)/ })).toBeNull()
  expect(calls('POST')).toEqual([['/transfers/Poupança mensal/reversal', undefined]])
})

test('filters by account and period through the address, defaulting to the last 3 months', async () => {
  renderWithProviders(<TransfersPage />, '/transfers')
  const lastRequest = () =>
    new URLSearchParams(
      String(
        vi
          .mocked(apiFetch)
          .mock.calls.filter(([path]) => path.startsWith('/transfers?'))
          .at(-1)?.[0],
      ).split('?')[1],
    )

  expect(
    await screen.findByRole('button', { name: 'Período: Últimos 3 meses' }),
  ).toBeInTheDocument()
  expect(
    screen.getByText('Movimentos entre as tuas contas. Não contam como receita nem como despesa.'),
  ).toBeInTheDocument()
  await waitFor(() => expect(lastRequest().get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/))
  expect(lastRequest().has('accountId')).toBe(false)

  await userEvent.click(screen.getByRole('combobox', { name: 'Conta: todas' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Poupança' }))
  await waitFor(() => expect(lastRequest().get('accountId')).toBe(A2))
  expect(screen.getByRole('combobox', { name: 'Conta: Poupança' })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Período: Últimos 3 meses' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Todo o período' }))
  await waitFor(() => expect(lastRequest().has('from')).toBe(false))
  expect(lastRequest().has('to')).toBe(false)
  expect(lastRequest().get('accountId')).toBe(A2)
  expect(screen.getByRole('button', { name: 'Período: Todo o período' })).toBeInTheDocument()
})

test('while the accounts load or fail, the dialog does not ask for two accounts', async () => {
  let settle = () => {}
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path.startsWith('/accounts')) {
      await new Promise<void>((_, reject) => {
        settle = () => reject(new ApiError({ title: 'Error', status: 500 }))
      })
    }
    return fakeApi(path, init) as never
  })
  renderWithProviders(<TransfersPage />, '/transfers')
  await userEvent.click(await screen.findByRole('button', { name: 'Nova transferência' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova transferência' }))
  expect(dialog.getByRole('status')).toHaveTextContent('A carregar…')
  expect(dialog.queryByText(/precisas de pelo menos duas/)).toBeNull()

  settle()
  expect(await dialog.findByRole('alert')).toHaveTextContent('Não foi possível carregar as contas')

  vi.mocked(apiFetch).mockImplementation(async (path, init) => fakeApi(path, init) as never)
  await userEvent.click(dialog.getByRole('button', { name: 'Tentar de novo' }))
  expect(await dialog.findByRole('combobox', { name: 'De' })).toBeInTheDocument()
})

test('ignores values in the URL that the API would reject', async () => {
  renderWithProviders(
    <TransfersPage />,
    '/transfers?page=9999999&accountId=x&from=2026-02-31&to=0000-01-01',
  )
  expect(
    await screen.findByRole('button', { name: 'Período: Últimos 3 meses' }),
  ).toBeInTheDocument()
  const requested = vi
    .mocked(apiFetch)
    .mock.calls.map(([path]) => path)
    .filter((path) => path.startsWith('/transfers?'))
  expect(requested.length).toBeGreaterThan(0)
  for (const path of requested) {
    expect(path).toMatch(/[?&]page=1(&|$)/)
    expect(path).not.toMatch(/accountId|02-31|0000/)
  }
})
