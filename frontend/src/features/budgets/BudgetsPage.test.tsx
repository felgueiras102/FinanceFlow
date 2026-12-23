import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderWithProviders } from '@/features/auth/test-utils'
import type { Category } from '@/features/categories/tree'
import { apiFetch, ApiError } from '@/lib/api'
import { money, today } from '@/lib/format'
import { BudgetsPage } from './BudgetsPage'
import { monthProgress } from './month'
import type { Budget } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

const category = (id: string, name: string, rest: Partial<Category> = {}): Category => ({
  id,
  name,
  kind: 'EXPENSE',
  parentId: null,
  archived: false,
  ...rest,
})

const categories: Category[] = [
  category('c-tra', 'Transportes'),
  category('c-res', 'Restauração'),
  category('c-sup', 'Supermercado'),
  category('c-casa', 'Casa'),
  category('c-renda', 'Renda', { parentId: 'c-casa' }),
  category('c-laz', 'Lazer'),
  category('c-sau', 'Saúde'),
  category('c-edu', 'Educação'),
  category('c-old', 'Antiga', { archived: true }),
  category('c-sal', 'Salário', { kind: 'INCOME' }),
]

const budget = (categoryId: string, limit: string, spent: string, month = '2026-03'): Budget => ({
  id: `b-${categoryId}`,
  categoryId,
  categoryName: categories.find((c) => c.id === categoryId)!.name,
  month,
  limit,
  spent,
  remaining: (Number(limit) - Number(spent)).toFixed(2),
  percent: Math.floor((Number(spent) * 100) / Number(limit)),
  currency: 'EUR',
})

// Os valores do Figma, pela ordem da API (por nome).
const march = () => [
  budget('c-casa', '600.00', '420.00'),
  budget('c-laz', '200.00', '96.00'),
  budget('c-res', '200.00', '184.00'),
  budget('c-sau', '200.00', '21.00'),
  budget('c-sup', '400.00', '312.00'),
  budget('c-tra', '150.00', '168.00'),
]

let budgets: Budget[]

/** API em memória: guarda as alterações para a lista seguinte já as trazer. */
function fakeApi(path: string, init: RequestInit = {}): unknown {
  if (path === '/me') return { timezone: 'Europe/Lisbon', locale: 'pt-PT', baseCurrency: 'EUR' }
  if (path === '/categories?includeArchived=true') return categories
  if (!init.method && path.startsWith('/budgets?month=')) {
    return budgets.filter((b) => b.month === path.split('=')[1])
  }
  const body = init.body ? JSON.parse(init.body as string) : {}
  const id = path.split('/')[2]
  if (init.method === 'POST' && path === '/budgets') {
    budgets = [...budgets, budget(body.categoryId, body.limit, '0.00', body.month)]
  } else if (init.method === 'PATCH') {
    budgets = budgets.map((b) =>
      b.id === id ? { ...b, ...budget(b.categoryId, body.limit, b.spent) } : b,
    )
  } else if (init.method === 'DELETE') {
    budgets = budgets.filter((b) => b.id !== id)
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

// o Testing Library troca os espaços especiais do Intl por espaços normais
const eur = (value: string) => money(value, 'pt-PT', 'EUR').replace(/\s/g, ' ')

function Location() {
  return <output aria-label="endereço">{useLocation().search}</output>
}

const renderPage = (search = '?month=2026-03') =>
  renderWithProviders(<BudgetsPage />, `/budgets${search}`)

beforeEach(() => {
  budgets = []
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => fakeApi(path, init) as never)
})

test('shows the totals, the warning and the rows by percent used', async () => {
  budgets = march()
  renderPage()
  expect(screen.getByRole('status')).toHaveTextContent('A carregar…')

  const rows = await screen.findAllByRole('listitem')
  expect(screen.getByRole('button', { name: 'Mês: Março 2026' })).toBeInTheDocument()

  const indicator = (label: string) => screen.getByText(label).closest('[data-slot=card]')!
  expect(indicator('Orçamentado')).toHaveTextContent(`${eur('1750')}6 categorias`)
  expect(indicator('Gasto até hoje')).toHaveTextContent(`${eur('1201')}68 % do total`)
  expect(indicator('Disponível')).toHaveTextContent(`${eur('549')}Mês terminado`)

  const warning = screen.getByRole('status')
  expect(warning).toHaveTextContent('Transportes já passou o limite e Restauração está nos 92 %')
  expect(warning).toHaveTextContent('A barra muda de cor quando uma categoria chega aos 80 %')

  expect(rows.map((row) => row.textContent?.split(/\d/)[0])).toEqual([
    'Transportes',
    'Restauração',
    'Supermercado',
    'Casa',
    'Lazer',
    'Saúde',
  ])
  expect(rows[0]).toHaveTextContent('168 € de 150 €Excedido em 18 €')
  expect(rows[1]).toHaveTextContent('92 % · restam 16 € · Perto do limite')
  expect(rows[5]).toHaveTextContent('10 % · restam 179 €')
  expect(
    within(rows[0]).getByRole('progressbar', { name: 'Transportes: 112 % do orçamento usado' }),
  ).toHaveAttribute('aria-valuenow', '100')
})

test('no warning below 80 %, and the parent counts alone', async () => {
  budgets = [
    budget('c-casa', '600.00', '420.00'),
    // a renda já está nos 420 € da casa
    budget('c-renda', '450.00', '300.00'),
    budget('c-laz', '10.00', '7.00'),
  ]
  renderPage()
  await screen.findAllByRole('listitem')
  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.getByText(eur('610'))).toBeInTheDocument() // 600 + 10, sem os 450 da renda
  expect(screen.getByText(eur('427'))).toBeInTheDocument()
  expect(screen.getByText('3 categorias')).toBeInTheDocument()
})

test('a negative available total is shown in red', async () => {
  budgets = [budget('c-tra', '150.00', '168.00')]
  renderPage()
  expect(await screen.findByText(eur('-18'))).toHaveClass('text-erro-texto')
  expect(screen.getByText('1 categoria')).toBeInTheDocument()
})

test('the empty state creates the first budget, with only expense categories left', async () => {
  budgets = [budget('c-laz', '200.00', '96.00', '2026-04')]
  renderPage()
  expect(await screen.findByText('Março ainda não tem orçamentos')).toBeInTheDocument()
  expect(screen.queryByText('Orçamentado')).toBeNull()
  // o do cabeçalho está sempre lá (Figma "Mês sem orçamentos")
  expect(screen.getByRole('button', { name: 'Novo orçamento' })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Criar o primeiro' }))
  const dialog = await screen.findByRole('dialog', { name: 'Novo orçamento' })
  expect(dialog).toHaveAccessibleDescription('Março de 2026')
  const form = within(dialog)
  expect(form.getByText('O gasto inclui as subcategorias.')).toBeInTheDocument()

  await userEvent.click(form.getByRole('button', { name: 'Criar orçamento' }))
  expect(await form.findByText('Escolhe uma categoria.')).toBeInTheDocument()
  expect(form.getByText('Escreve um valor maior que zero.')).toBeInTheDocument()
  expect(calls('POST')).toEqual([])

  await userEvent.click(form.getByRole('combobox', { name: 'Categoria' }))
  const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
  // sem rendimentos nem arquivadas; o orçamento de Lazer é de abril, por isso Lazer aparece
  expect(options).toEqual([
    'Casa',
    'Renda',
    'Educação',
    'Lazer',
    'Restauração',
    'Saúde',
    'Supermercado',
    'Transportes',
  ])
  await userEvent.click(screen.getByRole('option', { name: 'Renda' }))
  await userEvent.type(form.getByLabelText('Limite do mês'), '120,50')
  await userEvent.click(form.getByRole('button', { name: 'Criar orçamento' }))

  expect(await screen.findByRole('listitem')).toHaveTextContent('0 € de 120,50 €')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(calls('POST')).toEqual([
    ['/budgets', { categoryId: 'c-renda', month: '2026-03', limit: '120.50' }],
  ])
})

test('a duplicate budget shows the error next to the category', async () => {
  budgets = march()
  renderPage()
  await userEvent.click(await screen.findByRole('button', { name: 'Novo orçamento' }))
  const form = within(await screen.findByRole('dialog', { name: 'Novo orçamento' }))
  await userEvent.click(form.getByRole('combobox', { name: 'Categoria' }))
  // as categorias com orçamento neste mês não aparecem
  expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
    'Educação',
    'Renda',
  ])
  await userEvent.click(screen.getByRole('option', { name: 'Educação' }))
  await userEvent.type(form.getByLabelText('Limite do mês'), '50')

  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Conflict', status: 409 }))
  await userEvent.click(form.getByRole('button', { name: 'Criar orçamento' }))
  expect(
    await form.findByText('Já existe um orçamento para esta categoria neste mês.'),
  ).toBeInTheDocument()
  expect(form.getByRole('combobox', { name: 'Categoria' })).toHaveAccessibleDescription(
    'Já existe um orçamento para esta categoria neste mês.',
  )
})

test('clicking a row edits only the limit, and the focus returns to the row', async () => {
  budgets = march()
  renderPage()
  const row = await screen.findByRole('button', { name: 'Editar orçamento de Lazer' })
  await userEvent.click(row)

  const dialog = await screen.findByRole('dialog', { name: 'Editar orçamento' })
  const form = within(dialog)
  expect(form.getByLabelText('Categoria')).toBeDisabled()
  expect(form.getByLabelText('Categoria')).toHaveValue('Lazer')
  const limit = form.getByLabelText('Limite do mês')
  expect(limit).toHaveValue('200,00')
  await userEvent.clear(limit)
  await userEvent.type(limit, '0')
  await userEvent.click(form.getByRole('button', { name: 'Guardar' }))
  expect(await form.findByText('Escreve um valor maior que zero.')).toBeInTheDocument()

  await userEvent.clear(limit)
  await userEvent.type(limit, '99,10')
  // antes de guardar, mostra como fica e o limite que tinha
  expect(form.getByText(/^Era 200,00\s€\.$/)).toBeInTheDocument()
  const preview = within(form.getByRole('region', { name: 'Com este limite' }))
  expect(preview.getByText(/^96 % · restam 3,10\s€/)).toBeInTheDocument()
  await userEvent.click(form.getByRole('button', { name: 'Guardar' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls('PATCH')).toEqual([['/budgets/b-c-laz', { limit: '99.10' }]])
  expect(await screen.findByText('96 € de 99,10 €')).toBeInTheDocument()
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Editar orçamento de Lazer' })).toHaveFocus(),
  )
})

test('removing a budget asks for confirmation inside the edit dialog', async () => {
  budgets = march()
  renderPage()
  await userEvent.click(await screen.findByRole('button', { name: 'Editar orçamento de Saúde' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Editar orçamento' }))

  await userEvent.click(dialog.getByRole('button', { name: 'Remover' }))
  let confirm = await screen.findByRole('alertdialog', { name: 'Remover o orçamento de Saúde?' })
  expect(confirm).toHaveAccessibleDescription('As transações não são afetadas.')
  await userEvent.click(within(confirm).getByRole('button', { name: 'Cancelar' }))
  expect(calls('DELETE')).toEqual([])
  expect(screen.getByRole('dialog', { name: 'Editar orçamento' })).toBeInTheDocument()

  await userEvent.click(dialog.getByRole('button', { name: 'Remover' }))
  confirm = await screen.findByRole('alertdialog')
  await userEvent.click(within(confirm).getByRole('button', { name: 'Remover' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls('DELETE')).toEqual([['/budgets/b-c-sau', undefined]])
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(5))
  expect(screen.queryByText('Saúde')).toBeNull()
})

test('the month lives in the address and the picker moves between months', async () => {
  budgets = [...march(), budget('c-edu', '80.00', '10.00', '2026-04')]
  renderWithProviders(
    <>
      <BudgetsPage />
      <Location />
    </>,
    '/budgets?month=2026-03',
  )
  await screen.findAllByRole('listitem')

  await userEvent.click(screen.getByRole('button', { name: 'Mês: Março 2026' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Mês seguinte' }))

  expect(await screen.findByRole('button', { name: 'Mês: Abril 2026' })).toBeInTheDocument()
  expect(screen.getByRole('status', { name: 'endereço' })).toHaveTextContent('?month=2026-04')
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1))
  expect(screen.getByRole('listitem')).toHaveTextContent('Educação')
  // depende do dia de hoje: "Mês terminado", "N dias até ao fim do mês" ou "Ainda não começou"
  expect(screen.getByText(monthProgress('2026-04', today('Europe/Lisbon')))).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }))
  await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }))
  expect(await screen.findByRole('button', { name: 'Mês: Fevereiro 2026' })).toBeInTheDocument()
  expect(await screen.findByText('Fevereiro ainda não tem orçamentos')).toBeInTheDocument()
})

test('without a valid month in the address, shows the current one', async () => {
  renderPage('?month=2026-13')
  await screen.findByText(/ ainda não tem orçamentos$/)
  const month = today('Europe/Lisbon').slice(0, 7)
  expect(vi.mocked(apiFetch).mock.calls.map(([path]) => path)).toContain(`/budgets?month=${month}`)
})

test('recovers from an error', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path.startsWith('/budgets?')) throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path, init) as never
  })
  renderPage()
  const retry = await screen.findByRole('button', { name: 'Tentar de novo' })
  budgets = march()
  vi.mocked(apiFetch).mockImplementation(async (path, init) => fakeApi(path, init) as never)
  await userEvent.click(retry)
  expect(await screen.findAllByRole('listitem')).toHaveLength(6)
})

test('while the categories load or fail, the dialog does not say they all have a budget', async () => {
  let fail = () => {}
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path.startsWith('/categories')) {
      await new Promise<void>((_, reject) => {
        fail = () => reject(new ApiError({ title: 'Error', status: 500 }))
      })
    }
    return fakeApi(path, init) as never
  })
  renderPage()
  await userEvent.click(await screen.findByRole('button', { name: 'Novo orçamento' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Novo orçamento' }))
  expect(dialog.getByRole('status')).toHaveTextContent('A carregar…')
  expect(dialog.queryByText(/Todas as categorias de despesa já têm/)).toBeNull()

  fail()
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Não foi possível carregar as categorias',
  )

  vi.mocked(apiFetch).mockImplementation(async (path, init) => fakeApi(path, init) as never)
  await userEvent.click(dialog.getByRole('button', { name: 'Tentar de novo' }))
  expect(await dialog.findByRole('combobox', { name: 'Categoria' })).toBeInTheDocument()
})

test('without the categories there are no totals: a subcategory would count twice', async () => {
  budgets = [budget('c-casa', '600.00', '420.00'), budget('c-renda', '400.00', '400.00')]
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path.startsWith('/categories')) throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path, init) as never
  })
  renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Não foi possível carregar as categorias',
  )
  expect(screen.queryByText('Orçamentado')).toBeNull()
  expect(screen.getAllByRole('listitem')).toHaveLength(2)

  // editar não precisa delas
  await userEvent.click(screen.getByRole('button', { name: /Renda/ }))
  expect(await screen.findByLabelText('Limite do mês')).toBeInTheDocument()
})
