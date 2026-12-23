import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch, ApiError } from '@/lib/api'
import { TransactionsPage } from './TransactionsPage'
import type { Transaction } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

const A1 = '0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01'
const A2 = '0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a02'

const transaction = (id: string, rest: Partial<Transaction> = {}): Transaction => ({
  id,
  type: 'EXPENSE',
  accountId: A1,
  categoryId: 'c1',
  amount: '12.50',
  currency: 'EUR',
  date: '2026-03-12',
  description: id,
  status: 'CONFIRMED',
  reversalOfId: null,
  transferId: null,
  ...rest,
})

const desktopWidth = window.innerWidth
let transactions: Transaction[]
let total: number | undefined

/** API em memória: guarda as alterações para a lista seguinte já as trazer. */
function fakeApi(path: string, init: RequestInit = {}): unknown {
  if (path === '/me') return { timezone: 'Europe/Lisbon', locale: 'pt-PT', baseCurrency: 'EUR' }
  if (path === '/accounts?includeArchived=true') {
    return [
      { id: A1, name: 'Conta à ordem', type: 'CHECKING', currency: 'EUR', archived: false },
      // arquivada: a lista mostra o nome dela, e os formulários continuam com uma só conta
      { id: A2, name: 'Poupança', type: 'SAVINGS', currency: 'EUR', archived: true },
    ]
  }
  if (path === '/categories?includeArchived=true') {
    return [
      { id: 'c1', name: 'Supermercado', kind: 'EXPENSE', parentId: null, archived: false },
      { id: 'c2', name: 'Salário', kind: 'INCOME', parentId: null, archived: false },
    ]
  }
  if (!init.method && path.startsWith('/transactions?')) {
    const page = Number(new URLSearchParams(path.split('?')[1]).get('page'))
    return {
      items: transactions,
      page,
      limit: 25,
      total: total ?? transactions.length,
      net: '-412.30',
    }
  }
  const body = init.body ? JSON.parse(init.body as string) : {}
  const id = decodeURIComponent(path.split('/')[2] ?? '')
  if (path === '/transactions') {
    transactions = [transaction('new', body), ...transactions]
  } else if (init.method === 'PATCH') {
    transactions = transactions.map((t) => (t.id === id ? { ...t, ...body } : t))
  } else if (path.endsWith('/reversal')) {
    transactions = [
      transaction('r', { type: 'INCOME', description: `Estorno: ${id}`, reversalOfId: id }),
      ...transactions.map((t) => (t.id === id ? { ...t, status: 'REVERSED' as const } : t)),
    ]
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

const lastListUrl = () =>
  vi
    .mocked(apiFetch)
    .mock.calls.map(([path]) => path)
    .findLast((path) => path.startsWith('/transactions?'))

function Location() {
  return <output aria-label="endereço">{useLocation().search}</output>
}

const url = () => screen.getByLabelText('endereço').textContent
// o Testing Library troca os espaços especiais do Intl por espaços normais
const text = (element: Element) => element.textContent?.replace(/\s/g, ' ')

const renderPage = (search = '') =>
  renderWithProviders(
    <>
      <TransactionsPage />
      <Location />
    </>,
    `/transactions${search}`,
  )

const row = async (name: RegExp) => within(await screen.findByRole('row', { name }))

beforeEach(() => {
  transactions = [transaction('Pingo Doce')]
  total = undefined
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => fakeApi(path, init) as never)
})

afterEach(() => {
  window.innerWidth = desktopWidth
})

test('the filters come from the URL, so reloading keeps them', async () => {
  renderPage(
    `?type=EXPENSE&q=super&accountId=${A1}&from=2026-03-01&to=2026-03-31&page=2&sort=amount`,
  )
  await screen.findByRole('table')
  expect(lastListUrl()).toBe(
    `/transactions?page=2&sort=amount&accountId=${A1}&type=EXPENSE&from=2026-03-01&to=2026-03-31&q=super`,
  )
  expect(screen.getByRole('searchbox')).toHaveValue('super')
  expect(screen.getByRole('combobox', { name: 'Tipo: Despesa' })).toBeInTheDocument()
  expect(await screen.findByRole('combobox', { name: 'Conta: Conta à ordem' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Período: 1–31 mar 2026' })).toBeInTheDocument()
})

test('ignores values in the URL that the API would reject', async () => {
  renderPage('?page=1000001&sort=foo&direction=up&type=X&from=2026-02-31&accountId=a1&categoryId=x')
  await screen.findByRole('table')
  // sem período no endereço, o mês atual
  expect(lastListUrl()).toMatch(/^\/transactions\?page=1&from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}$/)
})

test('opens on the current month; "Todo o período" is kept in the URL', async () => {
  renderPage()
  await screen.findByRole('table')
  expect(lastListUrl()).toMatch(/from=\d{4}-\d{2}-01&to=/)
  await userEvent.click(screen.getByRole('button', { name: /^Período: / }))
  await userEvent.click(await screen.findByRole('button', { name: 'Todo o período' }))
  expect(url()).toBe('?period=all')
  await waitFor(() => expect(lastListUrl()).toBe('/transactions?page=1'))
  expect(screen.getByRole('button', { name: 'Período: Todo o período' })).toBeInTheDocument()
})

test('filters, searches after a pause and goes back to the first page', async () => {
  total = 60
  renderPage('?page=3')
  expect(
    await screen.findByText(/^A mostrar 51(–\d+)? de 60 · ordenado por data \(mais recentes\)$/),
  ).toBeInTheDocument()
  // o saldo é de todas as páginas, como vem da API
  expect(
    screen.getByText(/^60 transações em \S+ · saldo do período − 412,30 €$/),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Seguinte' })).toBeDisabled()

  await userEvent.click(screen.getByRole('combobox', { name: 'Tipo: todos' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Despesa' }))
  expect(url()).toBe('?type=EXPENSE')

  await userEvent.type(screen.getByRole('searchbox'), 'super')
  // a pausa é de 300 ms; com todos os testes a correr, 1 s (o predefinido) às vezes não chega
  await waitFor(() => expect(url()).toBe('?type=EXPENSE&q=super'), { timeout: 3000 })
  // o pedido sai logo a seguir ao endereço mudar; uma só pesquisa, não uma por tecla
  const searches = () => vi.mocked(apiFetch).mock.calls.filter(([path]) => path.includes('q='))
  await waitFor(() => expect(searches()).toHaveLength(1))

  await userEvent.click(await screen.findByRole('button', { name: 'Seguinte' }))
  expect(url()).toBe('?type=EXPENSE&q=super&page=2')
})

test('sorts by clicking the headers', async () => {
  renderPage()
  expect(await screen.findByRole('columnheader', { name: 'Data' })).toHaveAttribute(
    'aria-sort',
    'descending',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Montante' }))
  expect(url()).toBe('?sort=amount&direction=desc')
  await userEvent.click(await screen.findByRole('button', { name: 'Montante' }))
  expect(url()).toBe('?sort=amount&direction=asc')
  expect(screen.getByRole('columnheader', { name: 'Montante' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  )
})

test('clears the filters when nothing matches, including the search box', async () => {
  transactions = []
  renderPage('?q=ginásio&from=2025-03-01&to=2025-03-31')
  expect(
    await screen.findByText(
      'Nada corresponde a "ginásio" entre 1 e 31 de março de 2025. Experimenta outro período ou menos filtros.',
    ),
  ).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))
  expect(url()).toBe('')
  expect(screen.getByRole('searchbox')).toHaveValue('')
  // de volta ao mês atual, que também está vazio: o resto está em «Todo o período»
  expect(await screen.findByText(/^Sem transações em /)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ver todo o período' }))
  expect(url()).toBe('?period=all')
  expect(await screen.findByText('Ainda não tens transações')).toBeInTheDocument()
})

test('creates an expense', async () => {
  transactions = []
  renderPage('?period=all')
  await screen.findByText('Ainda não tens transações')
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar transação' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova transação' }))
  await userEvent.type(dialog.getByLabelText('Montante'), '12,5')
  await userEvent.click(dialog.getByRole('combobox', { name: 'Categoria' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Supermercado' }))
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar transação' }))

  expect((await row(/Supermercado/)).getByText(/^− 12,50/)).toHaveClass('text-erro-texto')
  expect(calls('POST')).toEqual([
    [
      '/transactions',
      {
        type: 'EXPENSE',
        accountId: A1,
        categoryId: 'c1',
        amount: '12.5',
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        description: '',
      },
    ],
  ])
})

test('edits only what changed and keeps the account and the type locked', async () => {
  renderPage()
  const edit = (await row(/Pingo Doce/)).getByRole('button', { name: 'Editar: Pingo Doce' })
  await userEvent.click(edit)
  const dialog = within(await screen.findByRole('dialog', { name: 'Editar transação' }))
  expect(dialog.getByLabelText('Conta')).toBeDisabled()
  expect(dialog.getByLabelText('Conta')).toHaveValue('Conta à ordem')
  expect(dialog.getByRole('radio', { name: 'Receita' })).toBeDisabled()
  expect(dialog.getByLabelText('Montante')).toHaveValue('12,50')

  await userEvent.type(dialog.getByLabelText('Descrição'), ' Porto')
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar alterações' }))
  expect(await screen.findByText('Pingo Doce Porto')).toBeInTheDocument()
  expect(calls('PATCH')).toEqual([
    ['/transactions/Pingo Doce', { description: 'Pingo Doce Porto' }],
  ])
  await waitFor(() => expect(edit).toHaveFocus())
})

test('a date before the opening of the account is shown on the date field', async () => {
  renderPage()
  await userEvent.click(
    (await row(/Pingo Doce/)).getByRole('button', { name: 'Editar: Pingo Doce' }),
  )
  const dialog = within(await screen.findByRole('dialog', { name: 'Editar transação' }))
  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({ title: 'Unprocessable', status: 422, code: 'DATE_BEFORE_ACCOUNT_OPENING' }),
  )
  await userEvent.type(dialog.getByLabelText('Descrição'), ' Porto')
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar alterações' }))
  expect(
    await dialog.findByText(
      'A data é anterior à abertura da conta. Escolhe uma data a partir desse dia.',
    ),
  ).toBeInTheDocument()
  expect(dialog.getByLabelText('Data')).toHaveAttribute('aria-invalid', 'true')
})

test('reverses after confirmation; neither side can be changed again', async () => {
  const success = vi.spyOn(toast, 'success')
  renderPage()
  await userEvent.click(
    (await row(/Pingo Doce/)).getByRole('button', { name: 'Estornar: Pingo Doce' }),
  )
  const dialog = within(await screen.findByRole('alertdialog'))
  expect(calls('POST')).toEqual([])
  await userEvent.click(dialog.getByRole('button', { name: 'Estornar' }))

  const reversal = await row(/Estorno: Pingo Doce/)
  expect(reversal.getByText(/^\+ 12,50/)).toHaveClass('text-sucesso-texto')
  const original = within(screen.getByText('Pingo Doce').closest('tr')!)
  expect(original.getByText('Pingo Doce')).toHaveClass('line-through')
  expect(original.getAllByText('Estornada')).not.toHaveLength(0)
  expect(screen.queryByRole('button', { name: /^(Editar|Estornar|Ações)/ })).toBeNull()
  expect(calls('POST')).toEqual([['/transactions/Pingo Doce/reversal', undefined]])
  expect(success).toHaveBeenCalledWith(
    'Transação estornada. O saldo da Conta à ordem foi atualizado.',
  )
})

test('transfer legs have no actions', async () => {
  transactions = [transaction('Poupança mensal', { type: 'TRANSFER_OUT', categoryId: null })]
  renderPage()
  const leg = await row(/Poupança mensal/)
  expect(leg.getByText('Transferência')).toBeInTheDocument()
  expect(leg.queryByRole('button')).toBeNull()
})

test('shows the API error next to the field', async () => {
  renderPage()
  await userEvent.click(
    (await row(/Pingo Doce/)).getByRole('button', { name: 'Editar: Pingo Doce' }),
  )
  const dialog = within(await screen.findByRole('dialog'))
  await userEvent.clear(dialog.getByLabelText('Montante'))
  await userEvent.type(dialog.getByLabelText('Montante'), '5')
  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({ title: 'Unprocessable', status: 422, errors: { amount: ['Too small.'] } }),
  )
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar alterações' }))
  expect(await dialog.findByText('Valor inválido.')).toBeInTheDocument()
  expect(dialog.getByLabelText('Montante')).toHaveAttribute('aria-invalid', 'true')
})

test('on mobile each transaction is a list item with a menu', async () => {
  window.innerWidth = 375
  renderPage('?type=EXPENSE')
  const item = within((await screen.findByText('Pingo Doce')).closest('li')!)
  expect(await item.findByText(/12 mar.* · Conta à ordem/)).toBeInTheDocument()
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByRole('button', { name: 'Filtros · 1' })).toBeInTheDocument()

  await userEvent.click(item.getByRole('button', { name: 'Ações de Pingo Doce' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Editar' }))
  expect(await screen.findByRole('dialog', { name: 'Editar transação' })).toBeInTheDocument()
})

test('the new transaction dialog also creates transfers', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path === '/accounts?includeArchived=true') {
      return [
        {
          id: A1,
          name: 'Conta à ordem',
          type: 'CHECKING',
          currency: 'EUR',
          archived: false,
          balance: '10.00',
        },
        {
          id: A2,
          name: 'Poupança',
          type: 'SAVINGS',
          currency: 'EUR',
          archived: false,
          balance: '0.00',
        },
      ] as never
    }
    if (path === '/transfers') return {} as never
    return fakeApi(path, init) as never
  })
  renderPage()
  await screen.findByRole('table')
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar transação' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova transação' }))
  await userEvent.click(dialog.getByRole('radio', { name: 'Transferência' }))

  expect(dialog.queryByRole('combobox', { name: 'Categoria' })).toBeNull()
  expect(dialog.getByRole('radio', { name: 'Transferência' })).toBeChecked()
  await userEvent.click(dialog.getByRole('combobox', { name: 'De' }))
  await userEvent.click(await screen.findByRole('option', { name: /^Conta à ordem/ }))
  await userEvent.click(dialog.getByRole('combobox', { name: 'Para' }))
  await userEvent.click(await screen.findByRole('option', { name: /^Poupança/ }))
  await userEvent.type(dialog.getByLabelText('Montante'), '5')
  await userEvent.click(dialog.getByRole('button', { name: 'Transferir' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls('POST')).toEqual([
    ['/transfers', expect.objectContaining({ fromAccountId: A1, toAccountId: A2, amount: '5' })],
  ])

  // e volta a abrir numa despesa
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar transação' }))
  const again = within(await screen.findByRole('dialog', { name: 'Nova transação' }))
  expect(again.getByRole('radio', { name: 'Despesa' })).toBeChecked()
  await userEvent.click(again.getByRole('radio', { name: 'Receita' }))
  await userEvent.click(again.getByRole('radio', { name: 'Transferência' }))
  await userEvent.click(again.getByRole('radio', { name: 'Receita' }))
  expect(again.getByRole('radio', { name: 'Receita' })).toBeChecked()
  expect(again.getByRole('combobox', { name: 'Categoria' })).toBeInTheDocument()
})

test('transactions created by a recurrence are labelled', async () => {
  transactions = [transaction('Netflix', { origin: 'RECURRING' }), transaction('Pingo Doce')]
  renderPage()
  expect((await row(/Netflix/)).getAllByText('Recorrente')).not.toHaveLength(0)
  expect((await row(/Pingo Doce/)).queryByText('Recorrente')).toBeNull()
})

test('imported transactions are labelled, and the CSV import is one click away', async () => {
  transactions = [transaction('Continente', { origin: 'IMPORTED' }), transaction('Pingo Doce')]
  renderPage()
  expect((await row(/Continente/)).getAllByText('Importada')).not.toHaveLength(0)
  expect((await row(/Pingo Doce/)).queryByText('Importada')).toBeNull()
  expect(screen.getByRole('link', { name: 'Importar CSV' })).toHaveAttribute('href', '/imports/new')
})

test('an imported transaction without a category is "Sem categoria", not a transfer', async () => {
  transactions = [transaction('Levantamento MB', { origin: 'IMPORTED', categoryId: null })]
  renderPage()
  const imported = await row(/Levantamento MB/)
  expect(imported.getByText('Sem categoria')).toBeInTheDocument()
  expect(imported.queryByText('Transferência')).toBeNull()
  expect(imported.queryByRole('link', { name: 'Ver transferência' })).toBeNull()
})

test('transfer legs link to the transfers page', async () => {
  transactions = [
    transaction('Poupança mensal', { type: 'TRANSFER_OUT', categoryId: null, transferId: 't1' }),
  ]
  renderPage()
  const leg = await row(/Poupança mensal/)
  // o texto (desktop) e o ícone (tablet): o CSS mostra só um
  const links = leg.getAllByRole('link', { name: 'Ver transferência' })
  expect(links).toHaveLength(2)
  for (const link of links) expect(link).toHaveAttribute('href', '/transfers')
})

test('a transfer is one row with both accounts, in the order the money moves', async () => {
  transactions = [
    transaction('Poupança mensal', {
      type: 'TRANSFER_OUT',
      categoryId: null,
      transferId: 't1',
      counterpartAccountId: A2,
    }),
    // filtrada por conta, a lista traz a perna de entrada: o sentido mantém-se
    transaction('Devolução', {
      type: 'TRANSFER_IN',
      accountId: A1,
      categoryId: null,
      transferId: 't2',
      counterpartAccountId: A2,
    }),
  ]
  renderPage()
  expect((await row(/Poupança mensal/)).getByText('Conta à ordem → Poupança')).toBeInTheDocument()
  expect((await row(/Devolução/)).getByText('Poupança → Conta à ordem')).toBeInTheDocument()
})

test('the "Estado" column, and the note after " · " on a second line', async () => {
  transactions = [transaction('Pingo Doce · compras da semana')]
  renderPage()
  expect(await screen.findByRole('columnheader', { name: 'Estado' })).toBeInTheDocument()
  const line = await row(/Pingo Doce/)
  expect(line.getByText('Pingo Doce')).toBeInTheDocument()
  expect(line.getByText('compras da semana')).toHaveClass('text-xs')
  expect(line.getByText('Confirmada')).toBeInTheDocument()
})

test('the reversal dialog says which transaction it is', async () => {
  transactions = [transaction('Café Avenida', { amount: '4.60', date: '2026-03-07' })]
  renderPage()
  await userEvent.click(
    (await row(/Café Avenida/)).getByRole('button', { name: 'Estornar: Café Avenida' }),
  )
  const dialog = within(await screen.findByRole('alertdialog'))
  expect(text(dialog.getByText(/^Café Avenida · 7 de março/))).toBe(
    'Café Avenida · 7 de março · − 4,60 €',
  )
})

test('while the accounts load, the dialog does not say there are none', async () => {
  let deliver = () => {}
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path.startsWith('/accounts')) await new Promise<void>((resolve) => (deliver = resolve))
    return fakeApi(path, init) as never
  })
  renderPage()
  await userEvent.click(await screen.findByRole('button', { name: 'Adicionar transação' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova transação' }))
  expect(dialog.getByRole('status')).toHaveTextContent('A carregar…')
  expect(dialog.queryByText(/ainda não tens nenhuma ativa/)).toBeNull()

  deliver()
  // a única conta ativa vem escolhida, mesmo tendo chegado depois de abrir
  expect(await dialog.findByRole('combobox', { name: 'Conta' })).toHaveTextContent('Conta à ordem')
})

test('if the accounts or the categories failed, the dialog says so and retries', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path.startsWith('/categories')) throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path, init) as never
  })
  renderPage()
  await userEvent.click(await screen.findByRole('button', { name: 'Adicionar transação' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova transação' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Não foi possível carregar as contas e as categorias',
  )

  vi.mocked(apiFetch).mockImplementation(async (path, init) => fakeApi(path, init) as never)
  await userEvent.click(dialog.getByRole('button', { name: 'Tentar de novo' }))
  expect(await dialog.findByLabelText('Montante')).toBeInTheDocument()
})

test('editing also waits for the accounts and the categories', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path.startsWith('/categories')) throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path, init) as never
  })
  renderPage()
  await userEvent.click(
    (await row(/Pingo Doce/)).getByRole('button', { name: 'Editar: Pingo Doce' }),
  )
  const dialog = within(await screen.findByRole('dialog', { name: 'Editar transação' }))
  expect(await dialog.findByRole('alert')).toBeInTheDocument()
})

test('a search in the URL longer than the API accepts is cut', async () => {
  renderPage(`?period=all&q=${'a'.repeat(400)}`)
  await screen.findByRole('table')
  expect(lastListUrl()).toBe(`/transactions?page=1&q=${'a'.repeat(100)}`)
})

test('an error of the API when reversing is shown in Portuguese', async () => {
  const error = vi.spyOn(toast, 'error')
  renderPage()
  await userEvent.click(
    (await row(/Pingo Doce/)).getByRole('button', { name: 'Estornar: Pingo Doce' }),
  )
  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({ title: 'Not Found', status: 404, detail: 'Transaction not found.' }),
  )
  await userEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Estornar' }),
  )
  await waitFor(() => expect(error).toHaveBeenCalledWith('Já não existe. Recarrega a página.'))
})
