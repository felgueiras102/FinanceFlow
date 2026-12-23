import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Account } from '@/features/accounts/types'
import { renderWithProviders } from '@/features/auth/test-utils'
import type { Budget } from '@/features/budgets/types'
import { apiFetch, ApiError } from '@/lib/api'
import { money } from '@/lib/format'
import { OverviewPage } from './OverviewPage'
import type { Cashflow, Dashboard, RecentTransaction, ReportSummary } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

const account = (id: string, name: string, archived = false) => ({ id, name, archived }) as Account

const budget = (categoryName: string, limit: string, spent: string): Budget => ({
  id: `b-${categoryName}`,
  categoryId: `c-${categoryName}`,
  categoryName,
  month: '2026-03',
  limit,
  spent,
  remaining: (Number(limit) - Number(spent)).toFixed(2),
  percent: Math.round((Number(spent) * 100) / Number(limit)),
  currency: 'EUR',
})

const recent = (rest: Partial<RecentTransaction> & Pick<RecentTransaction, 'id'>) => ({
  date: '2026-03-12',
  description: 'Pingo Doce',
  type: 'EXPENSE' as const,
  amount: '54.90',
  currency: 'EUR',
  status: 'CONFIRMED' as const,
  accountId: 'a-1',
  accountName: 'Conta à ordem',
  categoryId: 'c-sup',
  categoryName: 'Supermercado',
  ...rest,
})

// Os valores do Figma.
const dashboard = (period: { from: string; to: string }): Dashboard => ({
  period,
  currency: 'EUR',
  totalBalance: '12480.35',
  income: '2950.00',
  expense: '1812.46',
  net: '1137.54',
  topCategories: [],
  budgetsAtRisk: [],
  recentTransactions: [
    recent({ id: 't-1' }),
    recent({
      id: 't-2',
      date: '2026-03-11',
      description: 'Vencimento · Março',
      type: 'INCOME',
      amount: '1450.00',
      categoryId: 'c-sal',
      categoryName: 'Salário',
    }),
    recent({
      id: 't-3',
      date: '2026-03-10',
      description: 'Galp Av. da Liberdade',
      amount: '62.15',
      status: 'REVERSED',
      accountName: 'Cartão de crédito',
      categoryId: 'c-tra',
      categoryName: 'Transportes',
    }),
    // a API manda 10: o painel só mostra as 3 primeiras
    recent({ id: 't-4', date: '2026-03-08', description: 'Netflix' }),
  ],
  goals: [],
})

const summary = (period: { from: string; to: string }): ReportSummary => ({
  period,
  previousPeriod: { from: '2026-02-01', to: '2026-02-28' },
  currency: 'EUR',
  current: { income: '2950.00', expense: '1812.46', net: '1137.54' },
  // a mesma taxa de poupança, arredondada: 38,6 %
  previous: { income: '2917.90', expense: '1791.59', net: '1126.31' },
  change: { income: '1.1', expense: '9.8', net: '1.0' },
})

const MONTHS = ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03']
const cashflow = (empty = false): Cashflow => ({
  granularity: 'month',
  currency: 'EUR',
  period: { from: '2025-10-01', to: '2026-03-31' },
  items: MONTHS.map((month, i) => ({
    period: `${month}-01`,
    income: empty ? '0.00' : `${2800 + i * 30}.00`,
    expense: empty ? '0.00' : `${1500 + i * 50}.00`,
    net: '0.00',
  })),
})

let accounts: Account[]
let emptyCashflow: boolean

function fakeApi(path: string): unknown {
  const [route, search] = path.split('?')
  const params = new URLSearchParams(search)
  const period = { from: params.get('from')!, to: params.get('to')! }
  switch (route) {
    case '/me':
      return { timezone: 'Europe/Lisbon', locale: 'pt-PT', baseCurrency: 'EUR' }
    case '/accounts':
      return accounts
    case '/categories':
      return []
    case '/dashboard':
      return dashboard(period)
    case '/reports/summary':
      return summary(period)
    case '/reports/cashflow':
      return cashflow(emptyCashflow)
    case '/budgets':
      return params.get('month') === '2026-03'
        ? [
            budget('Casa', '600.00', '420.00'),
            budget('Lazer', '200.00', '96.00'),
            budget('Restauração', '200.00', '184.00'),
            budget('Saúde', '200.00', '21.00'),
            budget('Supermercado', '400.00', '312.00'),
            budget('Transportes', '150.00', '168.00'),
          ]
        : []
    default:
      throw new Error(`Unexpected request: ${path}`)
  }
}

const requested = () => vi.mocked(apiFetch).mock.calls.map(([path]) => path)

// o Testing Library troca os espaços especiais do Intl por espaços normais
const eur = (value: string) => money(value, 'pt-PT', 'EUR').replace(/\s/g, ' ')

function Location() {
  return <output aria-label="endereço">{useLocation().search}</output>
}

const MARCH = '?from=2026-03-01&to=2026-03-31'

const renderPage = (search = MARCH) =>
  renderWithProviders(
    <>
      <OverviewPage />
      <Location />
    </>,
    `/${search}`,
  )

const text = (element: Element) => element.textContent?.replace(/\s/g, ' ')

const indicator = (label: string) => screen.getByText(label).closest('[data-slot=card]')!

const desktopWidth = window.innerWidth
afterEach(() => {
  window.innerWidth = desktopWidth
})

beforeEach(() => {
  accounts = [account('a-1', 'Conta à ordem'), account('a-2', 'Cartão de crédito')]
  emptyCashflow = false
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path) => fakeApi(path) as never)
})

test('a new user is asked to create an account, with the next steps', async () => {
  accounts = []
  renderPage()
  expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument()

  expect(await screen.findByText('Começa por criar uma conta')).toBeInTheDocument()
  expect(screen.getByText('Ainda não há nada para resumir.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Criar conta' })).toHaveAttribute(
    'href',
    '/accounts?new=1',
  )

  const steps = within(screen.getByRole('list', { name: 'Próximos passos' })).getAllByRole('link')
  expect(steps.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
    ['Regista transaçõesÀ mão ou por importação do extrato do banco.', '/transactions'],
    ['Define orçamentosUm limite por mês para cada categoria.', '/budgets'],
    ['Cria objetivosReserva dinheiro para o que queres fazer.', '/goals'],
  ])
  // sem nada para resumir, não há período nem "Adicionar transação"
  expect(screen.queryByRole('radiogroup', { name: 'Período' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Adicionar transação' })).toBeNull()
})

test('archived accounts count in the total and do not make the user new', async () => {
  accounts = [account('a-1', 'Conta à ordem', true), account('a-2', 'Cartão de crédito', true)]
  renderPage()

  expect(await screen.findByText('Este é o resumo de março de 2026.')).toBeInTheDocument()
  expect(screen.queryByText('Começa por criar uma conta')).toBeNull()
  await screen.findByText('Saldo total')
  // o saldo total do /dashboard soma as arquivadas, por isso a contagem também
  expect(indicator('Saldo total')).toHaveTextContent(`${eur('12480.35')}em 2 contas`)
  expect(requested()).toContain('/accounts?includeArchived=true')
})

test('shows the indicators with the change, the chart, the budgets and the latest transactions', async () => {
  renderPage()
  expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument()
  expect(screen.getByRole('status', { name: '' })).toHaveTextContent('A carregar…')

  expect(await screen.findByText('Este é o resumo de março de 2026.')).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: 'Mês' })).toBeChecked()
  expect(screen.getByRole('button', { name: 'Período: Março 2026' })).toBeInTheDocument()

  // os 4 indicadores
  await screen.findByText('+ 1,1 % vs. fevereiro')
  expect(indicator('Saldo total')).toHaveTextContent(`${eur('12480.35')}em 2 contas`)
  expect(indicator('Receitas do mês')).toHaveTextContent(`${eur('2950')}+ 1,1 % vs. fevereiro`)
  expect(indicator('Despesas do mês')).toHaveTextContent(`${eur('1812.46')}+ 9,8 % vs. fevereiro`)
  expect(indicator('Taxa de poupança')).toHaveTextContent('38,6 %igual a fevereiro')
  // receitas a subir é bom; despesas a subir é mau
  expect(screen.getByText('+ 1,1 % vs. fevereiro')).toHaveClass('text-texto-destaque')
  expect(screen.getByText('+ 9,8 % vs. fevereiro')).toHaveClass('text-erro-texto')

  // o gráfico: 6 meses a acabar em março, também numa tabela para leitores de ecrã
  const chart = await screen.findByRole('table', {
    name: 'Receitas e despesas nos 6 meses até março de 2026',
  })
  expect(screen.getByText('6 meses até março de 2026')).toBeInTheDocument()
  const rows = within(chart).getAllByRole('row').slice(1)
  expect(rows.map(text)).toEqual(
    MONTHS.map((month, i) => {
      const name = new Intl.DateTimeFormat('pt-PT', { month: 'long', timeZone: 'UTC' }).format(
        new Date(`${month}-01`),
      )
      const label = `${name[0].toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`
      return `${label}${eur(String(2800 + i * 30))}${eur(String(1500 + i * 50))}`
    }),
  )
  expect(requested()).toContain('/reports/cashflow?from=2025-10-01&to=2026-03-31&granularity=month')

  // os 4 orçamentos mais usados de março
  const budgets = (await screen.findByRole('heading', { name: /^Orçamentos de março/ })).closest(
    '[data-slot=card]',
  ) as HTMLElement
  expect(await within(budgets).findByText('5 de 6 dentro do limite')).toBeInTheDocument()
  expect(
    within(budgets)
      .getAllByRole('listitem')
      .map((item) => item.textContent?.split(/\d/)[0]),
  ).toEqual(['Transportes', 'Restauração', 'Supermercado', 'Casa'])
  expect(within(budgets).getByRole('link', { name: 'Ver todos os orçamentos' })).toHaveAttribute(
    'href',
    '/budgets?month=2026-03',
  )

  // as últimas transações
  const latest = screen.getByRole('region', { name: 'Últimas transações' })
  const [, ...transactions] = within(latest).getAllByRole('row')
  expect(transactions.map(text)).toEqual([
    `12 marPingo DoceSupermercadoConta à ordem− ${eur('54.90')}`,
    `11 marVencimento · MarçoSalárioConta à ordem+ ${eur('1450')}`,
    `10 marGalp Av. da LiberdadeEstornadaTransportesCartão de crédito− ${eur('62.15')}`,
  ])
  expect(within(transactions[2]).getByText('Galp Av. da Liberdade')).toHaveClass('line-through')
  expect(within(latest).getByRole('link', { name: 'Ver todas as transações' })).toHaveAttribute(
    'href',
    `/transactions${MARCH}`,
  )
})

test('on mobile: the balance first, the budgets at risk and a floating button', async () => {
  window.innerWidth = 375
  renderPage()

  expect(await screen.findByText('Março de 2026')).toBeInTheDocument()
  const balance = (await screen.findByText('Saldo total')).parentElement!
  expect(balance).toHaveClass('bg-fundo-inverso')
  expect(balance).toHaveTextContent(eur('12480.35'))
  expect(screen.getByText('Receitas', { selector: 'dt' })).toBeInTheDocument()
  expect(screen.queryByText('Taxa de poupança')).toBeNull()

  // só os que passaram dos 80 %
  const risk = screen
    .getByRole('heading', { name: 'Orçamentos em risco' })
    .closest('[data-slot=card]') as HTMLElement
  await within(risk).findByText('Transportes')
  expect(
    within(risk)
      .getAllByRole('listitem')
      .map((item) => item.textContent?.split(/\d/)[0]),
  ).toEqual(['Transportes', 'Restauração'])

  const latest = screen.getByRole('region', { name: 'Últimas transações' })
  expect(within(latest).getAllByRole('listitem')).toHaveLength(3)
  expect(within(latest).getByText('Supermercado · 12 mar')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Adicionar transação' }))
  expect(await screen.findByRole('dialog', { name: 'Nova transação' })).toBeInTheDocument()
})

test('on mobile the unit of the period is chosen inside the period button', async () => {
  window.innerWidth = 375
  renderPage()
  expect(screen.queryByRole('radio', { name: 'Trimestre' })).toBeNull()
  await userEvent.click(await screen.findByRole('button', { name: 'Período: Março 2026' }))
  await userEvent.click(await screen.findByRole('radio', { name: 'Ano' }))
  expect(screen.getByRole('status', { name: 'endereço' })).toHaveTextContent(
    /\?from=\d{4}-01-01&to=\d{4}-12-31/,
  )
})

test('on a tablet: three indicators in one row and the budgets at risk', async () => {
  window.innerWidth = 768
  renderPage()
  expect(await screen.findByText('Resumo de março de 2026')).toBeInTheDocument()
  await screen.findByText('Saldo total')
  expect(screen.getByText('Despesas', { selector: 'dt' })).toBeInTheDocument()
  expect(screen.queryByText('Taxa de poupança')).toBeNull()
  expect(screen.getByRole('heading', { name: 'Orçamentos em risco' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Adicionar transação' })).toHaveTextContent(
    'Adicionar transação',
  )
})

test('changing the period updates the address and the data', async () => {
  renderPage()
  await screen.findByText('Este é o resumo de março de 2026.')

  await userEvent.click(screen.getByRole('button', { name: 'Período: Março 2026' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Período anterior' }))

  expect(screen.getByRole('status', { name: 'endereço' })).toHaveTextContent(
    '?from=2026-02-01&to=2026-02-28',
  )
  expect(await screen.findByText('Este é o resumo de fevereiro de 2026.')).toBeInTheDocument()
  await waitFor(() => expect(requested()).toContain('/dashboard?from=2026-02-01&to=2026-02-28'))
  expect(requested()).toContain('/reports/summary?from=2026-02-01&to=2026-02-28')
  expect(requested()).toContain('/reports/cashflow?from=2025-09-01&to=2026-02-28&granularity=month')
  expect(requested()).toContain('/budgets?month=2026-02')
  expect(await screen.findByText('Ainda não tens orçamentos para este mês.')).toBeInTheDocument()
  expect(screen.getByText('Receitas do mês')).toBeInTheDocument()

  // trocar de unidade vai para o trimestre de hoje e apaga a página das Transações
  await userEvent.click(screen.getByRole('radio', { name: 'Trimestre' }))
  expect(screen.getByRole('radio', { name: 'Trimestre' })).toBeChecked()
  expect(screen.getByText('Receitas do trimestre')).toBeInTheDocument()
})

test('greets by first name and compares the balance with the end of the previous month', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path === '/me')
      return { name: 'Ana Silva', timezone: 'Europe/Lisbon', locale: 'pt-PT', baseCurrency: 'EUR' }
    // o saldo no fim do mês anterior: 12 480,35 € agora é + 4,2 %
    if (path.includes('asOf=')) return [{ ...accounts[0], balance: '11977.30' }]
    return fakeApi(path) as never
  })
  renderPage('')

  expect(await screen.findByRole('heading', { level: 1, name: 'Olá, Ana' })).toBeInTheDocument()
  await waitFor(() => expect(text(indicator('Saldo total'))).toMatch(/\+ 4,2 % vs\. \p{L}+/u))
  const asOf = requested().find((path) => path.includes('asOf='))
  expect(asOf).toMatch(/^\/accounts\?includeArchived=true&asOf=\d{4}-\d{2}-\d{2}$/)
})

test('a past period keeps the balance of today, without a comparison', async () => {
  renderPage()
  expect(
    text(await screen.findByText('Saldo total').then(() => indicator('Saldo total'))),
  ).toContain('em 2 contas')
  expect(requested().some((path) => path.includes('asOf='))).toBe(false)
})

test('without a period in the address, shows the current month', async () => {
  renderPage('')
  await screen.findByText(/^Este é o resumo de/)
  expect(requested().find((path) => path.startsWith('/dashboard?'))).toMatch(
    /^\/dashboard\?from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}$/,
  )
  expect(screen.getByRole('radio', { name: 'Mês' })).toBeChecked()
})

test('without movements: no savings rate and an empty chart', async () => {
  emptyCashflow = true
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path.startsWith('/dashboard?')) {
      return {
        ...dashboard({ from: '2026-03-01', to: '2026-03-31' }),
        income: '0.00',
        expense: '0.00',
        net: '0.00',
        recentTransactions: [],
      } as never
    }
    if (path.startsWith('/reports/summary?')) {
      const zero = { income: '0.00', expense: '0.00', net: '0.00' }
      return {
        ...summary({ from: '2026-03-01', to: '2026-03-31' }),
        current: zero,
        previous: zero,
        change: { income: null, expense: null, net: null },
      } as never
    }
    return fakeApi(path) as never
  })
  renderPage()
  expect(
    await screen.findByText('Sem movimentos nos 6 meses até março de 2026'),
  ).toBeInTheDocument()
  expect(indicator('Taxa de poupança')).toHaveTextContent(/^Taxa de poupança—$/)
  expect(indicator('Receitas do mês')).toHaveTextContent(new RegExp(`^Receitas do mês${eur('0')}$`))
  expect(screen.getByText('Ainda não tens transações.')).toBeInTheDocument()
})

test('recovers from an error, with the title still there', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path.startsWith('/dashboard?')) throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path) as never
  })
  renderPage()
  const retry = await screen.findByRole('button', { name: 'Tentar de novo' })
  expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument()

  vi.mocked(apiFetch).mockImplementation(async (path) => fakeApi(path) as never)
  await userEvent.click(retry)
  expect(await screen.findByText('Saldo total')).toBeInTheDocument()
})

test('if the categories failed, the new transaction dialog says so', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path.startsWith('/categories')) throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path) as never
  })
  renderPage()
  await userEvent.click(await screen.findByRole('button', { name: 'Adicionar transação' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova transação' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Não foi possível carregar as contas e as categorias',
  )
})

test('in the current month, the chart shows the last 6 months', async () => {
  renderPage('')
  expect(await screen.findByText('Últimos 6 meses')).toBeInTheDocument()
  expect(
    await screen.findByRole('table', { name: 'Receitas e despesas nos últimos 6 meses' }),
  ).toBeInTheDocument()
})
