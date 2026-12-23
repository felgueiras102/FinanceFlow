import { fireEvent, screen, waitFor, within } from '@testing-library/react'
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
  } else if (path.endsWith('/unarchive')) {
    accounts = accounts.map((a) => (a.id === id ? { ...a, archived: false } : a))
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
  await waitFor(() => expect(dialog.getByLabelText('Moeda')).toHaveValue('EUR · Euro (€)'))
  await userEvent.click(dialog.getByRole('button', { name: 'Criar conta' }))
  expect(await dialog.findByText('Dá um nome à conta.')).toBeInTheDocument()
  expect(calls('POST')).toEqual([])

  await userEvent.type(dialog.getByLabelText('Nome'), 'Conta à ordem')
  await userEvent.clear(dialog.getByLabelText('Saldo inicial'))
  await userEvent.type(dialog.getByLabelText('Saldo inicial'), '1250,50')
  // o essencial é o nome, o tipo e o saldo (Figma "Nova conta"): o resto só aparece a pedido
  expect(dialog.getByText('Quanto tem a conta neste momento.')).toBeInTheDocument()
  expect(dialog.queryByLabelText('Data de abertura')).toBeNull()
  expect(dialog.queryByLabelText('IBAN (opcional)')).toBeNull()
  await userEvent.click(dialog.getByRole('button', { name: 'Mais detalhes (opcional)' }))
  // por omissão, hoje; uma data anterior deixa registar os movimentos antigos da conta
  const openingDate = dialog.getByLabelText<HTMLInputElement>('Data de abertura')
  expect(openingDate.value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  fireEvent.change(openingDate, { target: { value: '2026-01-01' } })
  expect(dialog.getByText('Quanto tinha a conta na data de abertura.')).toBeInTheDocument()
  await userEvent.click(dialog.getByRole('button', { name: 'Criar conta' }))

  expect(await screen.findByRole('listitem')).toHaveTextContent('Conta à ordemÀ ordem')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText(/^1 conta ativa · património líquido/)).toBeInTheDocument()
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

test('the bank and the IBAN identify the account, without showing the whole IBAN', async () => {
  accounts = [account('a', 'Conta à ordem')]
  renderWithProviders(<AccountsPage />)
  await openMenu('Conta à ordem', 'Editar')

  await userEvent.type(await screen.findByLabelText('Banco (opcional)'), 'CGD')
  await userEvent.type(screen.getByLabelText('IBAN (opcional)'), 'pt50 0002 0123 1234 5678 9015 4')
  // um cartão não tem IBAN: o campo é só das contas à ordem e de poupança
  expect(screen.queryByLabelText('Últimos 4 dígitos (opcional)')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

  await waitFor(() =>
    expect(calls('PATCH')).toEqual([
      [
        '/accounts/a',
        {
          name: 'Conta à ordem',
          type: 'CHECKING',
          institution: 'CGD',
          iban: 'PT50000201231234567890154',
        },
      ],
    ]),
  )
  const card = screen.getByRole('heading', { name: 'Conta à ordem' }).closest('li')!
  expect(await within(card).findByText(/CGD · PT50 ···· 0154$/)).toBeInTheDocument()
})

test('archives after confirmation and shows archived accounts on demand', async () => {
  accounts = [account('b', 'Velha'), account('a', 'Principal')]
  renderWithProviders(<AccountsPage />)

  await openMenu('Velha', 'Arquivar')
  await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
  expect(calls('POST')).toEqual([])
  await waitFor(() => expect(screen.getByRole('button', { name: 'Ações de Velha' })).toHaveFocus())

  await openMenu('Velha', 'Arquivar')
  const alert = await screen.findByRole('alertdialog', { name: 'Arquivar "Velha"?' })
  const dialog = within(alert)
  expect(alert).toHaveAccessibleDescription(
    'A conta deixa de aparecer nos formulários e não recebe novas transações. As que já tem ficam guardadas. As recorrências desta conta ficam em pausa. Podes reativá-la mais tarde.',
  )
  expect(dialog.getByText(/^Saldo .* · 0 transações$/)).toBeInTheDocument()
  // sem saldo, não há nada a avisar
  expect(dialog.queryByText(/A conta ainda tem/)).toBeNull()
  await userEvent.click(dialog.getByRole('button', { name: 'Arquivar conta' }))

  expect(await screen.findByText(/^1 conta ativa e 1 arquivada ·/)).toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(1)

  await userEvent.click(screen.getByRole('switch', { name: 'Mostrar arquivadas' }))
  expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('Arquivada')
  await userEvent.click(screen.getByRole('button', { name: 'Ações de Velha' }))
  expect(await screen.findByRole('menuitem', { name: 'Editar' })).toBeInTheDocument()
  expect(screen.queryByRole('menuitem', { name: 'Arquivar' })).not.toBeInTheDocument()
})

test('archiving an account with money warns about it, but does not block', async () => {
  // o Testing Library troca os espaços especiais do Intl por espaços normais
  const eur = (value: string) => money(value, 'pt-PT', 'EUR').replace(/\s/g, ' ')
  accounts = [
    { ...account('a', 'Poupança'), balance: '320.00', transactionCount: 1 },
    account('b', 'Carteira'),
  ]
  renderWithProviders(<AccountsPage />)

  await openMenu('Poupança', 'Arquivar')
  const dialog = within(await screen.findByRole('alertdialog', { name: 'Arquivar "Poupança"?' }))
  expect(dialog.getByText(`Saldo ${eur('320')} · 1 transação`)).toBeInTheDocument()
  expect(dialog.getByRole('status')).toHaveTextContent(
    `A conta ainda tem ${eur('320')}. Se o dinheiro já está noutro sítio, transfere-o antes de arquivares.`,
  )
  await userEvent.click(dialog.getByRole('button', { name: 'Arquivar conta' }))

  expect(await screen.findByText(/^1 conta ativa e 1 arquivada ·/)).toBeInTheDocument()
  expect(calls('POST')).toEqual([['/accounts/a/archive', undefined]])
})

test('keeps the dialog open and shows the errors of the API', async () => {
  accounts = [account('a', 'Conta')]
  renderWithProviders(<AccountsPage />)
  await openMenu('Conta', 'Editar')
  await screen.findByLabelText('Nome')

  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({
      title: 'Error',
      status: 422,
      errors: { name: ['This value should not be blank.'] },
    }),
  )
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(await screen.findByText('Preenche este campo.')).toBeInTheDocument()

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

test('?new=1, from the new user dashboard, opens the new account dialog once', async () => {
  renderWithProviders(<AccountsPage />, '/accounts?new=1')
  expect(await screen.findByRole('dialog', { name: 'Nova conta' })).toBeInTheDocument()

  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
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
  // o total não muda; o cartão da conta e o "Saldo por conta" mostram o novo saldo
  expect(screen.getAllByText(eur('749.5'))).toHaveLength(3)
})

test('the recent transfers fit the narrow column: actions in a menu, the status next to the account', async () => {
  accounts = [account('a', 'Conta à ordem'), account('b', 'Poupança')]
  const transfer = (id: string, status: 'CONFIRMED' | 'REVERSED') => ({
    id,
    fromAccountId: 'a',
    toAccountId: 'b',
    amount: '100.00',
    currency: 'EUR',
    date: '2026-03-01',
    description: 'Mensal',
    status,
    reversalOfId: null,
    legs: [],
  })
  vi.mocked(apiFetch).mockImplementation(async (path, init) =>
    path.startsWith('/transfers?')
      ? ({
          items: [transfer('t1', 'CONFIRMED'), transfer('t2', 'REVERSED')],
          page: 1,
          limit: 3,
          total: 2,
        } as never)
      : (fakeApi(path, init) as never),
  )
  renderWithProviders(<AccountsPage />)

  const table = within(await screen.findByRole('table'))
  // sem coluna de estado; a estornada diz-o ao lado da conta de destino
  expect(table.queryByRole('columnheader', { name: 'Estado' })).toBeNull()
  expect(table.getByRole('columnheader', { name: 'Ações' })).toBeInTheDocument()
  expect(table.getByText('Estornada')).toBeInTheDocument()
  // as ações ficam num menu, só na que ainda se pode mudar
  expect(table.getAllByRole('button', { name: 'Ações de Conta à ordem → Poupança' })).toHaveLength(
    1,
  )
  expect(table.queryByRole('button', { name: /^Estornar/ })).toBeNull()
  await userEvent.click(table.getByRole('button', { name: 'Ações de Conta à ordem → Poupança' }))
  expect(await screen.findByRole('menuitem', { name: 'Estornar' })).toBeInTheDocument()
})

const pickType = async (dialog: ReturnType<typeof within>, label: string) => {
  await userEvent.click(dialog.getByRole('combobox', { name: 'Tipo' }))
  await userEvent.click(await screen.findByRole('option', { name: label }))
}

test('the credit limit only shows for credit cards, and changing the type clears it', async () => {
  renderWithProviders(<AccountsPage />)
  await userEvent.click(await screen.findByRole('button', { name: 'Nova conta' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova conta' }))
  expect(dialog.queryByLabelText('Limite de crédito (opcional)')).toBeNull()

  await pickType(dialog, 'Cartão de crédito')
  const limit = dialog.getByLabelText('Limite de crédito (opcional)')
  await userEvent.type(limit, '0')
  await userEvent.type(dialog.getByLabelText('Nome'), 'Visa')
  await userEvent.click(dialog.getByRole('button', { name: 'Criar conta' }))
  expect(await dialog.findByText('O limite tem de ser maior do que zero.')).toBeInTheDocument()

  await pickType(dialog, 'Dinheiro')
  expect(dialog.queryByLabelText('Limite de crédito (opcional)')).toBeNull()
  await pickType(dialog, 'Cartão de crédito')
  expect(dialog.getByLabelText('Limite de crédito (opcional)')).toHaveValue('')

  await userEvent.type(dialog.getByLabelText('Limite de crédito (opcional)'), '1500,00')
  await userEvent.click(dialog.getByRole('button', { name: 'Criar conta' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls('POST')).toEqual([
    ['/accounts', expect.objectContaining({ type: 'CREDIT_CARD', creditLimit: '1500.00' })],
  ])
})

test('a card without a limit sends none, and a limit can be changed or removed', async () => {
  accounts = [
    {
      ...account('c', 'Visa'),
      type: 'CREDIT_CARD',
      creditLimit: '1500.00',
      creditUsed: '0.00',
      creditAvailable: '1500.00',
    },
  ]
  renderWithProviders(<AccountsPage />)

  // sem mexer no limite, ele não vai no pedido
  await openMenu('Visa', 'Editar')
  let dialog = within(await screen.findByRole('dialog', { name: 'Editar conta' }))
  expect(dialog.getByLabelText('Limite de crédito (opcional)')).toHaveValue('1500,00')
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

  await openMenu('Visa', 'Editar')
  dialog = within(await screen.findByRole('dialog', { name: 'Editar conta' }))
  await userEvent.clear(dialog.getByLabelText('Limite de crédito (opcional)'))
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

  expect(calls('PATCH')).toEqual([
    ['/accounts/c', { name: 'Visa', type: 'CREDIT_CARD' }],
    ['/accounts/c', { name: 'Visa', type: 'CREDIT_CARD', creditLimit: '' }],
  ])
})

test('shows how much of the limit is used, and says so when it was passed', async () => {
  accounts = [
    {
      ...account('a', 'Visa'),
      type: 'CREDIT_CARD',
      balance: '-412.80',
      creditLimit: '1500.00',
      creditUsed: '412.80',
      creditAvailable: '1087.20',
    },
    {
      ...account('b', 'Amex'),
      type: 'CREDIT_CARD',
      balance: '-1600.00',
      creditLimit: '1500.00',
      creditUsed: '1600.00',
      creditAvailable: '-100.00',
    },
    { ...account('c', 'Sem limite'), type: 'CREDIT_CARD', balance: '-50.00' },
  ]
  renderWithProviders(<AccountsPage />)
  // o Testing Library troca os espaços especiais do Intl por espaços normais
  const eur = (value: string) => money(value, 'pt-PT', 'EUR').replace(/\s/g, ' ')
  const card = (name: string) => within(screen.getByRole('heading', { name }).closest('li')!)
  await screen.findByRole('heading', { name: 'Visa' })

  expect(card('Visa').getByRole('progressbar', { name: 'Limite usado de Visa' })).toHaveValue(28)
  expect(card('Visa').getByText(`${eur('412.80')} de ${eur('1500')} · 28 %`)).toBeInTheDocument()
  expect(card('Visa').queryByText(/Limite ultrapassado/)).toBeNull()

  expect(card('Amex').getByRole('progressbar')).toHaveValue(100)
  expect(card('Amex').getByText('· Limite ultrapassado')).toBeInTheDocument()
  expect(card('Amex').getByText(/107 %/)).toBeInTheDocument()

  expect(card('Sem limite').queryByRole('progressbar')).toBeNull()
})

test('each card shows how many transactions it has, and when it was archived', async () => {
  accounts = [
    { ...account('a', 'Conta à ordem'), transactionCount: 86 },
    { ...account('b', 'Carteira'), transactionCount: 1 },
    {
      ...account('c', 'Antiga', true),
      transactionCount: 214,
      archivedAt: '2026-01-15T10:00:00+00:00',
    },
    { ...account('d', 'Mais antiga', true), transactionCount: 0 },
  ]
  renderWithProviders(<AccountsPage />)
  await userEvent.click(await screen.findByRole('switch'))
  const card = (name: string) => screen.getByRole('heading', { name }).closest('li')!

  expect(card('Conta à ordem')).toHaveTextContent('86 movimentos')
  expect(card('Carteira')).toHaveTextContent('1 movimento')
  expect(card('Antiga')).toHaveTextContent('214 movimentos · arquivada em janeiro de 2026')
  // arquivada antes de a data ser guardada
  expect(card('Mais antiga')).toHaveTextContent(/0 movimentos$/)
})

test('editing explains that the balance comes from the transactions', async () => {
  accounts = [account('a', 'Carteira')]
  renderWithProviders(<AccountsPage />)
  await openMenu('Carteira', 'Editar')

  const dialog = await screen.findByRole('dialog', { name: 'Editar conta' })
  expect(dialog).toHaveAccessibleDescription('Carteira')
  expect(
    within(dialog).getByText(
      'O saldo é calculado a partir das transações. Para o corrigires, regista uma transação.',
    ),
  ).toBeInTheDocument()
  expect(within(dialog).queryByLabelText('Moeda')).toBeNull()
  expect(within(dialog).queryByLabelText('Saldo inicial')).toBeNull()
})

test('an error in the hidden details opens them', async () => {
  renderWithProviders(<AccountsPage />)
  await userEvent.click(await screen.findByRole('button', { name: 'Nova conta' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova conta' }))
  await userEvent.type(dialog.getByLabelText('Nome'), 'Principal')
  await userEvent.click(dialog.getByRole('button', { name: 'Mais detalhes (opcional)' }))
  await userEvent.type(dialog.getByLabelText('IBAN (opcional)'), 'PT50')
  await userEvent.click(dialog.getByRole('button', { name: 'Mais detalhes (opcional)' }))
  expect(dialog.queryByLabelText('IBAN (opcional)')).toBeNull()

  await userEvent.click(dialog.getByRole('button', { name: 'Criar conta' }))
  expect(await dialog.findByLabelText('IBAN (opcional)')).toBeInvalid()
  expect(calls('POST')).toEqual([])
})

test('a hidden field with an invalid value neither blocks the form nor is sent', async () => {
  renderWithProviders(<AccountsPage />)
  await userEvent.click(await screen.findByRole('button', { name: 'Nova conta' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova conta' }))
  await userEvent.type(dialog.getByLabelText('Nome'), 'Visa')
  await userEvent.click(dialog.getByRole('button', { name: 'Mais detalhes (opcional)' }))
  await userEvent.type(dialog.getByLabelText('IBAN (opcional)'), 'PT50')
  await pickType(dialog, 'Cartão de crédito')
  await userEvent.type(dialog.getByLabelText('Últimos 4 dígitos (opcional)'), '12')
  await pickType(dialog, 'Dinheiro')
  await userEvent.click(dialog.getByRole('button', { name: 'Criar conta' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  const [[, body]] = calls('POST')
  expect(body).toMatchObject({ name: 'Visa', type: 'CASH' })
  expect(Object.keys(body)).toEqual(['name', 'type', 'openingBalance', 'openingDate'])
})

test('an archived account can be reactivated', async () => {
  accounts = [account('a', 'Principal'), account('b', 'Velha', true)]
  renderWithProviders(<AccountsPage />)
  await userEvent.click(await screen.findByRole('switch', { name: 'Mostrar arquivadas' }))
  await openMenu('Velha', 'Reativar')

  expect(await screen.findByText(/^2 contas ativas ·/)).toBeInTheDocument()
  expect(calls('POST')).toEqual([['/accounts/b/unarchive', undefined]])
  expect(screen.queryByText('Arquivada')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Ações de Velha' }))
  expect(await screen.findByRole('menuitem', { name: 'Arquivar' })).toBeInTheDocument()
  expect(screen.queryByRole('menuitem', { name: 'Reativar' })).toBeNull()
})
