import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderWithProviders } from '@/features/auth/test-utils'
import type { Cashflow, ReportSummary } from '@/features/dashboard/types'
import { apiFetch, ApiError } from '@/lib/api'
import { money } from '@/lib/format'
import { ReportsPage } from './ReportsPage'
import type { CategoryReport, CategoryShare } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

type Period = { from: string; to: string }

// Os valores do Figma ("Relatórios", 1.º trimestre de 2026).
const summary = (period: Period): ReportSummary => ({
  period,
  previousPeriod: { from: '2025-10-01', to: '2025-12-31' },
  currency: 'EUR',
  current: { income: '8720.00', expense: '5112.46', net: '3607.54' },
  previous: { income: '8524.00', expense: '5444.56', net: '3079.44' },
  change: { income: '2.3', expense: '-6.1', net: '17.1' },
})

const FIGMA_MONTHS: Record<string, [string, string, string]> = {
  '2026-01': ['2860.00', '1650.10', '1209.90'],
  '2026-02': ['2910.00', '1649.90', '1260.10'],
  '2026-03': ['2950.00', '1812.46', '1137.54'],
}

/** Um item por mês entre from e to, como a API (a zero quando não há movimentos). */
function cashflow({ from, to }: Period, zero = false): Cashflow {
  const items: Cashflow['items'] = []
  for (let d = new Date(`${from.slice(0, 7)}-01`); d.toISOString() <= to;) {
    const month = d.toISOString().slice(0, 7)
    const [income, expense, net] = zero
      ? ['0.00', '0.00', '0.00']
      : (FIGMA_MONTHS[month] ?? ['2500.00', '1600.00', '900.00'])
    items.push({ period: `${month}-01`, income, expense, net })
    d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))
  }
  return { granularity: 'month', currency: 'EUR', period: { from, to }, items }
}

const share = (name: string, total: string, percent: string): CategoryShare => ({
  categoryId: `c-${name}`,
  name,
  total,
  percent,
})

const expenses = (period: Period): CategoryReport => ({
  type: 'EXPENSE',
  currency: 'EUR',
  period,
  total: '5112.46',
  items: [
    { ...share('Casa', '1290.00', '25.2'), children: [share('Renda', '1000.00', '19.6')] },
    { ...share('Supermercado', '968.40', '18.9'), children: [] },
    { ...share('Transportes', '552.10', '10.8'), children: [] },
    { ...share('Restauração', '521.80', '10.2'), children: [] },
    { ...share('Lazer', '402.30', '7.9'), children: [] },
    { ...share('Saúde', '400.00', '7.8'), children: [] },
    { ...share('Educação', '350.00', '6.8'), children: [] },
    { ...share('Comunicações', '250.00', '4.9'), children: [] },
    { ...share('Vestuário', '200.00', '3.9'), children: [] },
    { ...share('Presentes', '120.00', '2.3'), children: [] },
    { ...share('Diversos', '57.86', '1.1'), children: [] },
  ],
})

const income = (period: Period): CategoryReport => ({
  type: 'INCOME',
  currency: 'EUR',
  period,
  total: '8720.00',
  items: [
    { ...share('Salário', '8000.00', '91.7'), children: [] },
    { ...share('Outros rendimentos', '720.00', '8.3'), children: [] },
  ],
})

let empty: boolean

function fakeApi(path: string): unknown {
  const [route, search] = path.split('?')
  const params = new URLSearchParams(search)
  const period = { from: params.get('from')!, to: params.get('to')! }
  switch (route) {
    case '/me':
      return { timezone: 'Europe/Lisbon', locale: 'pt-PT', baseCurrency: 'EUR' }
    case '/reports/summary':
      return summary(period)
    case '/reports/cashflow':
      return cashflow(period, empty)
    // o saldo no fim de cada mês: aqui, mil euros por cada mês do ano (abril, 4000 €)
    case '/accounts':
      return empty ? [] : [{ balance: `${Number(params.get('asOf')!.slice(5, 7)) * 1000}.00` }]
    case '/reports/categories': {
      const report = params.get('type') === 'INCOME' ? income(period) : expenses(period)
      return empty ? { ...report, total: '0.00', items: [] } : report
    }
    default:
      throw new Error(`Unexpected request: ${path}`)
  }
}

const requested = () => vi.mocked(apiFetch).mock.calls.map(([path]) => path)
const reportRequests = () => requested().filter((path) => path.startsWith('/reports/'))

// o Testing Library troca os espaços especiais do Intl por espaços normais
const eur = (value: string) => money(value, 'pt-PT', 'EUR').replace(/\s/g, ' ')
const text = (element: Element) => element.textContent?.replace(/\s/g, ' ')

const Q1 = '?from=2026-01-01&to=2026-03-31'
const Q1_PERIOD = { from: '2026-01-01', to: '2026-03-31' }
const renderPage = (search = Q1) => renderWithProviders(<ReportsPage />, `/reports${search}`)

/** O cartão de um indicador, procurado só dentro do `<dl>` (há outros "Receitas" na página). */
const indicator = (label: string) =>
  within(document.querySelector('dl')!).getByText(label).closest('[data-slot=card]')!

const card = async (title: string) =>
  (await screen.findByRole('heading', { name: title })).closest('[data-slot=card]') as HTMLElement

beforeEach(() => {
  empty = false
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path) => fakeApi(path) as never)
})

test('shows the indicators with the change against the previous quarter', async () => {
  renderPage()
  expect(screen.getByRole('heading', { level: 1, name: 'Relatórios' })).toBeInTheDocument()
  expect(screen.getByText('Janeiro a março de 2026')).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: 'Trimestre' })).toBeChecked()

  await screen.findByText('+ 2,3 % vs. trimestre anterior')
  expect(indicator('Receitas')).toHaveTextContent(
    `Receitas${eur('8720')}+ 2,3 % vs. trimestre anterior`,
  )
  expect(indicator('Despesas')).toHaveTextContent(
    `Despesas${eur('5112.46')}− 6,1 % vs. trimestre anterior`,
  )
  // receitas a subir é bom; despesas a descer também
  expect(screen.getByText('+ 2,3 % vs. trimestre anterior')).toHaveClass('text-texto-destaque')
  expect(screen.getByText('− 6,1 % vs. trimestre anterior')).toHaveClass('text-texto-destaque')
  expect(indicator('Poupado')).toHaveTextContent(`Poupado${eur('3607.54')}41,4 % das receitas`)
  await waitFor(() =>
    expect(indicator('Maior categoria')).toHaveTextContent(
      `Maior categoriaCasa${eur('1290')} · 25 %`,
    ),
  )
})

test('shows the top 5 categories, "Outras" and the 12-month chart', async () => {
  renderPage()

  const categories = await card('Despesas por categoria')
  expect(await within(categories).findByText(`Trimestre · ${eur('5112.46')}`)).toBeInTheDocument()
  expect(within(categories).getAllByRole('listitem').map(text)).toEqual([
    `Casa25 %${eur('1290')}`,
    `Supermercado19 %${eur('968.40')}`,
    `Transportes11 %${eur('552.10')}`,
    `Restauração10 %${eur('521.80')}`,
    `Lazer8 %${eur('402.30')}`,
    `Outras (6)27 %${eur('1377.86')}`,
  ])
  expect(within(categories).getByRole('figure')).toHaveAccessibleName(
    /^Despesas por categoria em janeiro a março de 2026/,
  )

  // o gráfico: o saldo no fim dos 12 meses que acabam em março, também numa tabela
  const chart = await card('Saldo no fim de cada mês')
  const table = await within(chart).findByRole('table', {
    name: 'Saldo no fim de cada um dos 12 meses até março de 2026',
  })
  expect(within(chart).getByRole('figure')).toHaveAccessibleName(
    /^Saldo de todas as contas no fim de cada um dos 12 meses até março de 2026/,
  )
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows).toHaveLength(12)
  expect(text(rows[0])).toBe(`Abril 2025${eur('4000')}`)
  expect(text(rows[11])).toBe(`Março 2026${eur('3000')}`)

  expect(requested()).toContain('/accounts?includeArchived=true&asOf=2025-04-30')
  expect(requested()).toContain('/accounts?includeArchived=true&asOf=2026-03-31')
  expect(requested()).toContain('/reports/categories?from=2026-01-01&to=2026-03-31&type=EXPENSE')
})

test('the monthly table has a row per month of the period, with a caption', async () => {
  renderPage()
  const table = await screen.findByRole('table', {
    name: 'Receitas, despesas, saldo e poupança de cada mês de janeiro a março de 2026',
  })
  const [header, ...rows] = within(table).getAllByRole('row')
  expect(within(header).getAllByRole('columnheader').map(text)).toEqual([
    'Mês',
    'Receitas',
    'Despesas',
    'Saldo do mês',
    'Poupança',
  ])
  expect(rows.map(text)).toEqual([
    `Janeiro 2026+ ${eur('2860')}− ${eur('1650.10')}+ ${eur('1209.90')}42,3 %`,
    `Fevereiro 2026+ ${eur('2910')}− ${eur('1649.90')}+ ${eur('1260.10')}43,3 %`,
    `Março 2026+ ${eur('2950')}− ${eur('1812.46')}+ ${eur('1137.54')}38,6 %`,
  ])
  expect(within(rows[0]).getByRole('rowheader')).toHaveTextContent('Janeiro 2026')
  expect(requested()).toContain('/reports/cashflow?from=2026-01-01&to=2026-03-31&granularity=month')
})

test('the detail by category shows the subcategories and switches to income', async () => {
  renderPage()
  const expenseTable = await screen.findByRole('table', {
    name: /^Despesas por categoria em janeiro a março de 2026/,
  })
  const rows = within(expenseTable).getAllByRole('row')
  expect(rows.slice(1, 3).map(text)).toEqual([
    `Casa${eur('1290')}25,2 %`,
    `↳Renda${eur('1000')}19,6 %`,
  ])
  expect(within(rows[2]).getByRole('rowheader')).toHaveClass('pl-10')
  expect(text(rows.at(-1)!)).toBe(`Total${eur('5112.46')}100,0 %`)

  expect(screen.getByRole('radio', { name: 'Despesas' })).toBeChecked()
  await userEvent.click(screen.getByRole('radio', { name: 'Receitas' }))
  await waitFor(() =>
    expect(requested()).toContain('/reports/categories?from=2026-01-01&to=2026-03-31&type=INCOME'),
  )
  const incomeTable = await screen.findByRole('table', { name: /^Receitas por categoria/ })
  expect(within(incomeTable).getAllByRole('row').slice(1).map(text)).toEqual([
    `Salário${eur('8000')}91,7 %`,
    `Outros rendimentos${eur('720')}8,3 %`,
    `Total${eur('8720')}100,0 %`,
  ])
  // o cartão "Despesas por categoria" continua com as despesas
  expect(within(await card('Despesas por categoria')).getByText('Casa')).toBeInTheDocument()
})

test('expenses without a category show as "Sem categoria", so the totals add up', async () => {
  // a API junta-as num item com categoryId e name a null (ex.: linhas importadas sem categoria)
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (!path.startsWith('/reports/categories?')) return fakeApi(path) as never
    return {
      ...expenses(Q1_PERIOD),
      total: '1338.20',
      items: [
        { ...share('Casa', '1290.00', '96.4'), children: [] },
        { categoryId: null, name: null, total: '48.20', percent: '3.6', children: [] },
      ],
    } as never
  })
  renderPage()

  const table = await screen.findByRole('table', { name: /^Despesas por categoria/ })
  expect(within(table).getAllByRole('row').slice(1).map(text)).toEqual([
    `Casa${eur('1290')}96,4 %`,
    `Sem categoria${eur('48.2')}3,6 %`,
    `Total${eur('1338.2')}100,0 %`,
  ])
  expect(
    within(await card('Despesas por categoria')).getByText('Sem categoria'),
  ).toBeInTheDocument()
})

test('without movements: empty categories, an empty chart and months at zero', async () => {
  empty = true
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path.startsWith('/reports/summary?')) {
      const zero = { income: '0.00', expense: '0.00', net: '0.00' }
      return {
        ...summary({ from: '2026-01-01', to: '2026-03-31' }),
        current: zero,
        previous: zero,
        change: { income: null, expense: null, net: null },
      } as never
    }
    return fakeApi(path) as never
  })
  renderPage()

  expect(await screen.findByText('Sem saldo nos 12 meses até março de 2026')).toBeInTheDocument()
  expect(await screen.findAllByText('Sem despesas neste período.')).toHaveLength(2)
  // sem valor anterior não há variação; sem receitas não há percentagem
  expect(indicator('Receitas')).toHaveTextContent(new RegExp(`^Receitas${eur('0')}$`))
  expect(indicator('Poupado')).toHaveTextContent(new RegExp(`^Poupado${eur('0')}$`))
  expect(indicator('Maior categoria')).toHaveTextContent('Maior categoria—Sem despesas no período')

  const table = screen.getByRole('table', { name: /^Receitas, despesas, saldo e poupança/ })
  expect(text(within(table).getAllByRole('row')[1])).toBe(
    `Janeiro 2026${eur('0')}${eur('0')}${eur('0')}—`,
  )
})

test('a "from" after the "to" written in the address is swapped by usePeriod', async () => {
  renderPage('?from=2026-03-31&to=2026-01-01')
  expect(await screen.findByText('Janeiro a março de 2026')).toBeInTheDocument()
  await screen.findByText('+ 2,3 % vs. trimestre anterior')
  expect(screen.queryByText('A data de início tem de ser anterior à de fim.')).toBeNull()
  // nenhum pedido sai com as datas trocadas
  expect(reportRequests().every((path) => !path.includes('from=2026-03-31'))).toBe(true)
  expect(requested()).toContain('/reports/summary?from=2026-01-01&to=2026-03-31')
})

test('an invalid date in the address falls back to the current month', async () => {
  renderPage('?from=2026-13-45&to=2026-03-31')
  await waitFor(() => expect(reportRequests().length).toBeGreaterThan(0))
  expect(reportRequests().find((path) => path.startsWith('/reports/summary?'))).toMatch(
    /^\/reports\/summary\?from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}$/,
  )
  expect(screen.getByRole('radio', { name: 'Mês' })).toBeChecked()
})

test.each([
  '?from=2026-02-31&to=2026-03-31',
  '?from=0001-01-01&to=9999-12-31',
  '?from=1899-01-01&to=1899-01-31',
  '?from=2020-01-01&to=2025-01-01',
])('a period that the API would reject falls back to the current month (%s)', async (search) => {
  renderPage(search)
  await waitFor(() => expect(reportRequests().length).toBeGreaterThan(0))
  expect(reportRequests().find((path) => path.startsWith('/reports/summary?'))).toMatch(
    /^\/reports\/summary\?from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}$/,
  )
  expect(requested().join()).not.toMatch(/1899|0001|9999|2020/)
  expect(screen.getByRole('radio', { name: 'Mês' })).toBeChecked()
})

test('recovers from an error, with the title still there', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path.startsWith('/reports/summary?')) throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path) as never
  })
  renderPage()
  const retry = await screen.findByRole('button', { name: 'Tentar de novo' })
  expect(screen.getByRole('heading', { level: 1, name: 'Relatórios' })).toBeInTheDocument()

  vi.mocked(apiFetch).mockImplementation(async (path) => fakeApi(path) as never)
  await userEvent.click(retry)
  expect(await screen.findByText('Poupado')).toBeInTheDocument()
})

test('a failed category report only affects its card', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path.startsWith('/reports/categories?')) throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path) as never
  })
  renderPage()
  const categories = await card('Despesas por categoria')
  expect(
    await within(categories).findByText('Não foi possível carregar as categorias.'),
  ).toBeInTheDocument()
  expect(screen.getByText('Poupado')).toBeInTheDocument()
  expect(indicator('Maior categoria')).toHaveTextContent(/^Maior categoria—$/)
})

test('in the current month, the balance chart shows the last 12 months', async () => {
  renderPage('')
  const chart = await card('Saldo no fim de cada mês')
  expect(within(chart).getByText('Últimos 12 meses')).toBeInTheDocument()
  expect(
    await within(chart).findByRole('table', {
      name: 'Saldo no fim de cada um dos últimos 12 meses',
    }),
  ).toBeInTheDocument()
})

test.each([
  ['2026-03-12', 'Últimos 3 meses', 'Saldo no fim de cada um dos últimos 3 meses'],
  ['2026-01-10', 'Janeiro de 2026', 'Saldo no fim de janeiro de 2026'],
])('in the current year, on %s, only the months that started count', async (day, title, table) => {
  vi.useFakeTimers({ now: new Date(`${day}T12:00:00Z`), toFake: ['Date'] })
  try {
    renderPage('?from=2026-01-01&to=2026-12-31')
    const chart = await card('Saldo no fim de cada mês')
    expect(within(chart).getByText(title)).toBeInTheDocument()
    expect(await within(chart).findByRole('table', { name: table })).toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})
