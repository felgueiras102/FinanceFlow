import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Account } from '@/features/accounts/types'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch, ApiError } from '@/lib/api'
import { money } from '@/lib/format'
import { GoalsPage } from './GoalsPage'
import type { SavingsGoal } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

// a descrição acessível mantém os espaços especiais do Intl
const eur = (value: string) => money(value, 'pt-PT', 'EUR')

const account = (id: string, name: string, balance: string, allocated: string): Account => {
  const available = (Number(balance) - Number(allocated)).toFixed(2)
  return {
    id,
    name,
    type: 'SAVINGS',
    openingBalance: '0.00',
    openingDate: '2026-01-01',
    currency: 'EUR',
    archived: false,
    balance,
    transactionCount: 3,
    archivedAt: null,
    creditLimit: null,
    creditUsed: null,
    creditAvailable: null,
    allocated,
    available,
    warning: Number(available) < 0,
    institution: null,
    iban: null,
    cardLastDigits: null,
    lastTransactionDate: null,
  }
}

const goal = (
  id: string,
  name: string,
  contributed: string,
  targetAmount: string,
  targetDate: string | null,
): SavingsGoal => {
  const percent = Math.floor((Number(contributed) * 100) / Number(targetAmount))
  return {
    id,
    name,
    targetAmount,
    currency: 'EUR',
    targetDate,
    status: percent >= 100 ? 'ACHIEVED' : 'ACTIVE',
    contributed,
    remaining: Math.max(0, Number(targetAmount) - Number(contributed)).toFixed(2),
    progressPercent: percent,
  }
}

// Os valores do Figma; a API devolve-os pela ordem de criação.
const figmaGoals = () => [
  goal('g-emerg', 'Fundo de emergência', '2700.00', '6000.00', '2026-12-31'),
  goal('g-port', 'Portátil novo', '800.00', '800.00', '2026-02-28'),
  goal('g-ferias', 'Férias nos Açores', '900.00', '1500.00', '2026-08-31'),
  goal('g-carro', 'Revisão do carro', '500.00', '650.00', '2026-06-30'),
]
const figmaAccounts = () => [
  account('a-poup', 'Poupança', '4600.00', '4400.00'),
  account('a-cart', 'Carteira', '361.00', '500.00'),
  account('a-ordem', 'Conta à ordem', '8000.00', '0.00'),
]

let goals: SavingsGoal[]
let accounts: Account[]

/** API em memória: guarda as alterações para a lista seguinte já as trazer. */
function fakeApi(path: string, init: RequestInit = {}): unknown {
  if (path === '/me') return { timezone: 'Europe/Lisbon', locale: 'pt-PT', baseCurrency: 'EUR' }
  if (path.startsWith('/accounts?')) {
    return path.endsWith('=true') ? accounts : accounts.filter((a) => !a.archived)
  }
  if (!init.method && path === '/savings-goals') return goals
  const body = init.body ? JSON.parse(init.body as string) : {}
  const id = path.split('/')[2]
  const current = goals.find((g) => g.id === id)
  if (init.method === 'POST' && path === '/savings-goals') {
    const created = goal('g-new', body.name, '0.00', body.targetAmount, body.targetDate ?? null)
    goals = [...goals, created]
    return created
  }
  if (init.method === 'POST' && path.endsWith('/contributions') && current) {
    const contributed = (Number(current.contributed) + Number(body.amount)).toFixed(2)
    const updated = goal(id, current.name, contributed, current.targetAmount, current.targetDate)
    goals = goals.map((g) => (g.id === id ? updated : g))
    accounts = accounts.map((a) =>
      a.id === body.accountId
        ? account(a.id, a.name, a.balance, (Number(a.allocated) + Number(body.amount)).toFixed(2))
        : a,
    )
    return updated
  }
  if (init.method === 'PATCH' && current) {
    const updated = goal(
      id,
      body.name ?? current.name,
      current.contributed,
      body.targetAmount ?? current.targetAmount,
      body.targetDate === undefined ? current.targetDate : body.targetDate,
    )
    goals = goals.map((g) => (g.id === id ? updated : g))
    return updated
  }
  if (init.method === 'DELETE' && current) {
    goals = goals.filter((g) => g.id !== id)
    return undefined
  }
  throw new Error(`Unexpected request: ${init.method} ${path}`)
}

const calls = (method: string) =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === method)
    .map(([path, init]) => [path, init?.body ? JSON.parse(init.body as string) : undefined])

const renderPage = () => renderWithProviders(<GoalsPage />, '/goals')

beforeEach(() => {
  goals = figmaGoals()
  accounts = figmaAccounts()
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => fakeApi(path, init) as never)
})

test('shows the cards (active first), the over-allocation warning and the allocations', async () => {
  renderPage()
  expect(screen.getByRole('status')).toHaveTextContent('A carregar…')

  expect(await screen.findByText('Fundo de emergência')).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1, name: 'Objetivos' })).toBeInTheDocument()
  expect(
    await screen.findByText('4 objetivos · 4 900,00 € reservados nas tuas contas'),
  ).toBeInTheDocument()

  // os atingidos vão para o fim
  expect(
    screen.getAllByRole('listitem').map((li) => within(li).getByRole('heading').textContent),
  ).toEqual(['Fundo de emergência', 'Férias nos Açores', 'Revisão do carro', 'Portátil novo'])
  const portatil = screen.getAllByRole('listitem')[3]
  expect(portatil).toHaveTextContent('Atingido')
  expect(within(portatil).queryByRole('button', { name: /Contribuir/ })).toBeNull()
  expect(screen.getAllByRole('button', { name: /^Contribuir para / })).toHaveLength(3)

  // amarelo, não vermelho: é só um aviso
  const warning = screen.getByRole('status')
  expect(warning).toHaveClass('bg-aviso-fundo')
  expect(warning).toHaveTextContent(
    'Carteira tem 500,00 € reservados, mas só 361,00 € de saldo. Podes continuar, mas convém ajustar as contribuições.',
  )
  expect(screen.queryByRole('alert')).toBeNull()

  const table = screen.getByRole('table', { name: 'Reservado e disponível por conta' })
  const rows = within(table).getAllByRole('row').slice(1)
  // só as contas com reservas
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent(
    'PoupançaSaldo 4 600,00 €Reservado 4 400,00 €Disponível 200,00 €',
  )
  expect(rows[1]).toHaveTextContent('CarteiraSaldo 361,00 €Reservado 500,00 €Disponível − 139,00 €')
  expect(within(rows[1]).getAllByRole('cell')[3]).toHaveClass('text-erro-texto')
  expect(within(rows[0]).getAllByRole('cell')[3]).toHaveClass('text-texto-destaque')
})

test('no warning when every account covers its reservations', async () => {
  accounts = [account('a-poup', 'Poupança', '4600.00', '4400.00')]
  renderPage()
  await screen.findByText('4 objetivos · 4 400,00 € reservados nas tuas contas')
  expect(screen.queryByRole('status')).toBeNull()
})

test('the empty state creates the first goal', async () => {
  goals = []
  accounts = [account('a-ordem', 'Conta à ordem', '8000.00', '0.00')]
  renderPage()
  expect(await screen.findByText('Ainda não tens objetivos')).toBeInTheDocument()
  expect(screen.getByText('Dinheiro reservado para o que queres fazer')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Novo objetivo' })).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()

  await userEvent.click(screen.getByRole('button', { name: 'Criar o primeiro objetivo' }))
  const form = within(await screen.findByRole('dialog', { name: 'Novo objetivo' }))
  expect(form.getByText('Depois vais reservando dinheiro das tuas contas.')).toBeInTheDocument()
  await userEvent.click(form.getByRole('button', { name: 'Criar objetivo' }))
  expect(await form.findByText('Dá um nome ao objetivo.')).toBeInTheDocument()
  expect(form.getByText('Escreve um valor.')).toBeInTheDocument()
  expect(calls('POST')).toEqual([])

  await userEvent.type(form.getByLabelText('Nome'), 'Curso de fotografia')
  await userEvent.type(form.getByLabelText('Quanto queres juntar'), '480,50')
  await userEvent.click(form.getByRole('button', { name: 'Criar objetivo' }))

  expect(await screen.findByText('Curso de fotografia')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(calls('POST')).toEqual([
    ['/savings-goals', { name: 'Curso de fotografia', targetAmount: '480.50' }],
  ])
  expect(screen.getByRole('listitem')).toHaveTextContent('0 % · Faltam 480,50 €')
  expect(screen.getByRole('button', { name: 'Novo objetivo' })).toBeInTheDocument()
})

test('editing sends only what changed and previews the new percentage', async () => {
  renderPage()
  const opener = await screen.findByRole('button', { name: 'Editar objetivo Férias nos Açores' })
  await userEvent.click(opener)
  const dialog = await screen.findByRole('dialog', { name: 'Editar objetivo' })
  expect(dialog).toHaveAccessibleDescription(`Férias nos Açores · ${eur('900')} reservados`)
  const form = within(dialog)
  expect(form.getByLabelText('Até quando')).toHaveValue('2026-08-31')

  const target = form.getByLabelText('Quanto queres juntar')
  expect(target).toHaveValue('1500,00')
  expect(target).toHaveAccessibleDescription('Passas a ter 60 %.')
  await userEvent.clear(target)
  await userEvent.type(target, '1800')
  expect(target).toHaveAccessibleDescription('Passas a ter 50 %.')
  await userEvent.clear(target)
  await userEvent.type(target, '900')
  expect(target).toHaveAccessibleDescription('Já atingiste este valor.')
  await userEvent.clear(target)
  await userEvent.type(target, '1.800')
  expect(target).not.toHaveAccessibleDescription()
  await userEvent.clear(target)
  await userEvent.type(target, '1800,00')
  await userEvent.clear(form.getByLabelText('Até quando'))
  await userEvent.click(form.getByRole('button', { name: 'Guardar' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls('PATCH')).toEqual([
    ['/savings-goals/g-ferias', { targetAmount: '1800.00', targetDate: null }],
  ])
  expect(await screen.findByText('50 % · Faltam 900,00 €')).toBeInTheDocument()
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Editar objetivo Férias nos Açores' })).toHaveFocus(),
  )
})

test('deleting asks for confirmation, calls DELETE and moves the focus to "Novo objetivo"', async () => {
  renderPage()
  await userEvent.click(
    await screen.findByRole('button', { name: 'Editar objetivo Férias nos Açores' }),
  )
  const edit = within(await screen.findByRole('dialog', { name: 'Editar objetivo' }))

  await userEvent.click(edit.getByRole('button', { name: 'Apagar' }))
  let confirm = await screen.findByRole('alertdialog', { name: 'Apagar "Férias nos Açores"?' })
  expect(confirm).toHaveAccessibleDescription(
    `Os ${eur('900')} reservados voltam a ficar disponíveis nas tuas contas. Nenhuma transação é apagada.`,
  )
  expect(within(confirm).getByRole('alert')).toHaveTextContent(
    'O objetivo e as contribuições deixam de aparecer nesta página.',
  )
  await userEvent.click(within(confirm).getByRole('button', { name: 'Cancelar' }))
  expect(calls('DELETE')).toEqual([])
  expect(screen.getByRole('dialog', { name: 'Editar objetivo' })).toBeInTheDocument()

  await userEvent.click(edit.getByRole('button', { name: 'Apagar' }))
  confirm = await screen.findByRole('alertdialog')
  await userEvent.click(within(confirm).getByRole('button', { name: 'Apagar objetivo' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls('DELETE')).toEqual([['/savings-goals/g-ferias', undefined]])
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
  expect(screen.queryByText('Férias nos Açores')).toBeNull()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Novo objetivo' })).toHaveFocus())
})

test('after an over-allocating contribution the warning stays on the page', async () => {
  accounts = [
    account('a-poup', 'Poupança', '4600.00', '4400.00'),
    account('a-ordem', 'Conta à ordem', '100.00', '0.00'),
  ]
  renderPage()
  const opener = await screen.findByRole('button', { name: 'Contribuir para Revisão do carro' })
  expect(screen.queryByRole('status')).toBeNull()
  await userEvent.click(opener)
  const form = within(await screen.findByRole('dialog', { name: 'Contribuir' }))
  await userEvent.click(form.getByRole('combobox', { name: 'Conta' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Conta à ordem' }))
  await userEvent.type(form.getByLabelText('Quanto'), '150')
  expect(form.getByRole('status')).toHaveTextContent('faltam 50,00 € para cobrir as reservas')
  await userEvent.click(form.getByRole('button', { name: 'Reservar na mesma' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls('POST')).toEqual([
    [
      '/savings-goals/g-carro/contributions',
      { accountId: 'a-ordem', amount: '150', date: expect.any(String) },
    ],
  ])
  // as contas voltam a ser pedidas: o aviso fica na página
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Conta à ordem tem 150,00 € reservados, mas só 100,00 € de saldo.',
  )
  // e o objetivo ficou atingido
  await waitFor(() => expect(opener).not.toBeInTheDocument())
  const card = screen.getByRole('heading', { name: 'Revisão do carro' }).closest('li')!
  expect(card).toHaveTextContent('100 % · Objetivo atingido')
  expect(card).toHaveTextContent('Atingido')
})

test('recovers from an error', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path === '/savings-goals') throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path, init) as never
  })
  renderPage()
  const retry = await screen.findByRole('button', { name: 'Tentar de novo' })
  vi.mocked(apiFetch).mockImplementation(async (path, init) => fakeApi(path, init) as never)
  await userEvent.click(retry)
  expect(await screen.findAllByRole('listitem')).toHaveLength(4)
})

test('the reserved total also counts archived accounts, but contributing does not offer them', async () => {
  accounts = accounts.map((a) => (a.id === 'a-cart' ? { ...a, archived: true } : a))
  renderPage()
  expect(
    await screen.findByText('4 objetivos · 4 900,00 € reservados nas tuas contas'),
  ).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Contribuir para Fundo de emergência' }))
  await userEvent.click(await screen.findByRole('combobox', { name: 'Conta' }))
  const options = await screen.findAllByRole('option')
  expect(options.map((option) => option.textContent)).toEqual(['Poupança', 'Conta à ordem'])
})

test('if the accounts failed, there is no total of zero and contributing waits for them', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path.startsWith('/accounts')) throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path, init) as never
  })
  renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar as contas')
  expect(screen.getByText('4 objetivos')).toBeInTheDocument()
  expect(screen.queryByText(/reservados nas tuas contas/)).toBeNull()

  await userEvent.click(screen.getByRole('button', { name: 'Contribuir para Fundo de emergência' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Contribuir' }))
  expect(dialog.getByRole('alert')).toBeInTheDocument()
  expect(dialog.queryByText(/Precisas de uma conta ativa/)).toBeNull()

  vi.mocked(apiFetch).mockImplementation(async (path, init) => fakeApi(path, init) as never)
  await userEvent.click(dialog.getByRole('button', { name: 'Tentar de novo' }))
  // a conta com mais dinheiro livre vem escolhida, como quando as contas já lá estavam
  expect(await dialog.findByRole('combobox', { name: 'Conta' })).toHaveTextContent('Conta à ordem')
})
