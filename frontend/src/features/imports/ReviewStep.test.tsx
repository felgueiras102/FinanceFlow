import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { apiFetch } from '@/lib/api'
import { accounts, batch, categories, importRow, me, renderImports } from './testing'
import type { ImportRow } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

const desktopWidth = window.innerWidth
let rows: ImportRow[]

/** A API em memória: as ações mudam as linhas, e a revisão seguinte já as traz. */
function fakeApi(path: string, init: RequestInit = {}): unknown {
  if (path === '/me') return me()
  if (path.startsWith('/accounts')) return accounts
  if (path === '/categories?includeArchived=false') return categories
  const patch = /^\/imports\/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01\/rows\/(\w+)(\/category)?$/.exec(
    path,
  )
  if (patch) {
    const body = JSON.parse(init.body as string)
    const change: Partial<ImportRow> = patch[2]
      ? { categoryId: body.categoryId, categorySuggested: false }
      : body.action === 'force'
        ? { status: 'VALID', forced: true }
        : body.action === 'unforce'
          ? { status: 'DUPLICATE', forced: false }
          : { status: 'SKIPPED' }
    rows = rows.map((r) => (r.id === patch[1] ? { ...r, ...change } : r))
    return rows.find((r) => r.id === patch[1])
  }
  if (init.method === 'DELETE' && path === '/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01') {
    return undefined
  }
  if (path === '/imports?page=1') return { items: [], page: 1, limit: 20, total: 0 }
  if (path.startsWith('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?')) {
    const status = new URLSearchParams(path.split('?')[1]).get('status')
    const items = status ? rows.filter((r) => r.status === status) : rows
    return batch({ rows: { items, page: 1, limit: 50, total: items.length } })
  }
  throw new Error(`Unexpected request: ${init.method ?? 'GET'} ${path}`)
}

const calls = (method: string) =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === method)
    .map(([path, init]) => [path, JSON.parse(init?.body as string)])

const row = async (name: RegExp) => within(await screen.findByRole('row', { name }))

beforeEach(() => {
  rows = [
    importRow(2, {
      description: 'COMPRA LIDL BENFICA',
      categoryId: 'c-super',
      categorySuggested: true,
    }),
    importRow(3, {
      description: 'PAG SERVICOS MEO',
      date: null,
      amount: null,
      status: 'INVALID',
      errorCode: 'INVALID_DATE',
      errorMessage: 'Invalid date "31/02/2026".',
      raw: ['31/02/2026', 'PAG SERVICOS MEO', '-42,99'],
    }),
    importRow(4, {
      description: 'LEVANTAMENTO MB',
      amount: null,
      status: 'INVALID',
      errorCode: 'INVALID_AMOUNT',
      raw: ['03/02/2026', 'LEVANTAMENTO MB', 'abc'],
    }),
    importRow(5, { description: 'TRF ANA SILVA', amount: '80.00' }),
    importRow(6, {
      description: 'GINASIO FITNESS',
      amount: '-34.90',
      status: 'DUPLICATE',
      errorCode: 'ALREADY_IMPORTED',
      errorMessage: 'Already imported into this account.',
    }),
    importRow(7, { description: 'CAFE AVENIDA', status: 'SKIPPED' }),
  ]
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => fakeApi(path, init) as never)
})

afterEach(() => {
  window.innerWidth = desktopWidth
})

test('shows every row with its result, the reason for errors and the counts in the tabs', async () => {
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  expect(await screen.findByText('Passo 3 de 4 · rever antes de importar')).toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'Caminho' })).toHaveTextContent(
    'Importar CSV/extrato_cgd_fevereiro_2026.csv',
  )
  for (const name of [
    'Todas · 6',
    'Válidas · 2',
    'Com erro · 2',
    'Duplicadas · 1',
    'Ignoradas · 1',
  ]) {
    expect(screen.getByRole('tab', { name })).toBeInTheDocument()
  }

  const date = await row(/PAG SERVICOS MEO/)
  expect(date.getByText('Com erro')).toBeInTheDocument()
  expect(date.getByText('A data 31/02/2026 não existe.')).toBeInTheDocument()
  expect(date.getByText('− 42,99 €')).toBeInTheDocument() // só a data está errada: o valor lê-se bem
  expect(date.queryByRole('button')).toBeNull()
  expect(date.queryByRole('combobox')).toBeNull()

  const amount = await row(/LEVANTAMENTO MB/)
  expect(amount.getByText('O valor "abc" não é um número.')).toBeInTheDocument()
  expect(amount.getByText('abc')).toBeInTheDocument() // o valor como vem no ficheiro

  const duplicate = await row(/GINASIO FITNESS/)
  expect(duplicate.getByText('Duplicada')).toBeInTheDocument()
  expect(duplicate.getByText('Já tens uma igual nesta conta.')).toBeInTheDocument()
  expect(duplicate.getByRole('button', { name: 'Importar mesmo assim linha 6' })).toBeVisible()
  expect(duplicate.getByRole('button', { name: 'Ignorar linha 6' })).toBeVisible()

  const valid = await row(/TRF ANA SILVA/)
  expect(valid.getByText('Válida')).toBeInTheDocument()
  expect(valid.getByText(/^\+ 80,00/)).toHaveClass('text-sucesso-texto')

  expect((await row(/CAFE AVENIDA/)).getByText('Ignorada')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Continuar com 2 transações' })).toBeEnabled()
})

test('forces a duplicate, then undoes it', async () => {
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  await userEvent.click(
    (await row(/GINASIO/)).getByRole('button', { name: 'Importar mesmo assim linha 6' }),
  )
  const forced = await row(/GINASIO/)
  expect(await forced.findByText('Vai ser importada')).toBeInTheDocument()
  expect(forced.getByText('Duplicada')).toBeInTheDocument() // continua a dizer porquê

  await userEvent.click(forced.getByRole('button', { name: 'Desfazer linha 6' }))
  expect(
    await (await row(/GINASIO/)).findByRole('button', { name: 'Importar mesmo assim linha 6' }),
  ).toBeVisible()
  expect(calls('PATCH')).toEqual([
    ['/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01/rows/r6', { action: 'force' }],
    ['/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01/rows/r6', { action: 'unforce' }],
  ])
})

test('row ids are encoded in the request path', async () => {
  rows = [importRow(2, { id: 'r 2?x', description: 'COMPRA LIDL BENFICA' })]
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  await userEvent.click((await row(/LIDL/)).getByRole('button', { name: 'Ignorar linha 2' }))
  await waitFor(() =>
    expect(calls('PATCH')[0]?.[0]).toBe(
      '/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01/rows/r%202%3Fx',
    ),
  )
})

test('skips a valid row and brings back a skipped one', async () => {
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  await userEvent.click((await row(/LIDL/)).getByRole('button', { name: 'Ignorar linha 2' }))
  expect(await (await row(/LIDL/)).findByText('Ignorada')).toBeInTheDocument()
  await userEvent.click(
    (await row(/CAFE AVENIDA/)).getByRole('button', { name: 'Importar mesmo assim linha 7' }),
  )
  await waitFor(() =>
    expect(calls('PATCH')).toEqual([
      ['/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01/rows/r2', { action: 'skip' }],
      ['/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01/rows/r7', { action: 'force' }],
    ]),
  )
})

test('the category column shows the suggestion and only categories of the same kind', async () => {
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  const lidl = await row(/LIDL/)
  const select = lidl.getByRole('combobox', { name: 'Categoria da linha 2' })
  await waitFor(() => expect(select).toHaveTextContent('Supermercado')) // as categorias chegam depois
  expect(lidl.getByText('Sugerida')).toBeInTheDocument()

  await userEvent.click(select)
  const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
  expect(options).toEqual(['Sem categoria', 'Casa', 'Supermercado']) // sem rendimentos nem arquivadas
  await userEvent.click(screen.getByRole('option', { name: 'Casa' }))

  const changed = await row(/LIDL/)
  await waitFor(() => expect(changed.queryByText('Sugerida')).toBeNull())
  expect(changed.getByRole('combobox', { name: 'Categoria da linha 2' })).toHaveTextContent('Casa')

  // "Sem categoria" envia null
  await userEvent.click(changed.getByRole('combobox', { name: 'Categoria da linha 2' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Sem categoria' }))
  await waitFor(() =>
    expect(calls('PUT')).toEqual([
      ['/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01/rows/r2/category', { categoryId: 'c-casa' }],
      ['/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01/rows/r2/category', { categoryId: null }],
    ]),
  )

  // uma entrada só pode ter categorias de rendimento
  await userEvent.click(
    (await row(/TRF ANA SILVA/)).getByRole('combobox', { name: 'Categoria da linha 5' }),
  )
  expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
    'Sem categoria',
    'Salário',
  ])
})

test('a long category name ends in an ellipsis instead of being cut mid-letter', async () => {
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  const select = (await row(/LIDL/)).getByRole('combobox', { name: 'Categoria da linha 2' })
  await waitFor(() => expect(select).toHaveTextContent('Supermercado'))
  // o nome fica num span com truncate, e inteiro na dica
  expect(within(select).getByText('Supermercado')).toHaveClass('truncate')
  expect(select).toHaveAttribute('title', 'Supermercado')
  expect(
    (await row(/TRF ANA SILVA/)).getByRole('combobox', { name: 'Categoria da linha 5' }),
  ).toHaveTextContent('Sem categoria')
})

test('discards the import from the review, after confirming, and goes back to the list', async () => {
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  await userEvent.click(await screen.findByRole('button', { name: 'Descartar importação' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Descartar esta importação?' })
  expect(calls('DELETE')).toEqual([])

  await userEvent.click(within(dialog).getByRole('button', { name: 'Descartar' }))

  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/imports$/))
  expect(vi.mocked(apiFetch)).toHaveBeenCalledWith(
    '/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01',
    { method: 'DELETE' },
  )
  expect(await screen.findByText('Ainda não importaste nenhum extrato')).toBeInTheDocument()
})

test('the tabs filter through the API and live in the address', async () => {
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  await row(/LIDL/)
  await userEvent.click(screen.getByRole('tab', { name: 'Com erro · 2' }))
  await waitFor(() => expect(screen.queryByRole('row', { name: /LIDL/ })).toBeNull())
  expect(screen.getByRole('row', { name: /MEO/ })).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent(
    '/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?status=INVALID',
  )
  expect(vi.mocked(apiFetch)).toHaveBeenCalledWith(
    '/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?page=1&status=INVALID',
  )
})

test('continues to the confirmation, and back', async () => {
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  await userEvent.click(await screen.findByRole('button', { name: 'Continuar com 2 transações' }))
  expect(await screen.findByText('Vais importar 2 transações')).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent(
    '/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?step=confirm',
  )
  await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
  expect(await screen.findByRole('tab', { name: 'Todas · 6' })).toBeInTheDocument()
})

test('on mobile each row is a card with the reason and the actions', async () => {
  window.innerWidth = 375
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  expect(await screen.findByText('Passo 3 de 4 · Rever')).toBeInTheDocument()
  // sem o caminho e só com os três filtros do Figma, que cabem sem deslizar
  expect(screen.queryByRole('navigation', { name: 'Caminho' })).toBeNull()
  expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
    'Todas',
    'Com erro',
    'Duplicadas',
  ])
  expect(screen.getByRole('progressbar', { name: 'Passo 3 de 4' })).toBeInTheDocument()
  expect(screen.queryByRole('table')).toBeNull()

  const card = within((await screen.findByText('GINASIO FITNESS')).closest('li')!)
  expect(card.getByText('Já tens uma igual nesta conta.')).toBeInTheDocument()
  expect(card.getByRole('button', { name: 'Importar mesmo assim linha 6' })).toBeVisible()
  const error = within(screen.getByText('PAG SERVICOS MEO').closest('li')!)
  expect(error.getByText('A data 31/02/2026 não existe.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Continuar com 2' })).toBeEnabled()
})

test('on mobile a filter from the address still shows its tab', async () => {
  window.innerWidth = 375
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?status=VALID')
  expect(await screen.findByRole('tab', { name: 'Válidas' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
})
