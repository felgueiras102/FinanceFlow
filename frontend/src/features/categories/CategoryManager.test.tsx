import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch, ApiError } from '@/lib/api'
import { CategoryManager } from './CategoryManager'
import type { Category } from './tree'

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

let categories: Category[]

/** API em memória: guarda as alterações para a lista seguinte já as trazer. */
function fakeApi(path: string, init: RequestInit = {}): unknown {
  if (path === '/categories?includeArchived=true') return categories
  const body = init.body ? JSON.parse(init.body as string) : {}
  const id = path.split('/')[2]
  if (init.method === 'POST' && path === '/categories') {
    categories = [...categories, { ...category('new', ''), ...body }]
  } else if (init.method === 'PATCH') {
    categories = categories.map((c) => (c.id === id ? { ...c, ...body } : c))
  } else if (path.endsWith('/unarchive')) {
    categories = categories.map((c) => (c.id === id ? { ...c, archived: false } : c))
  } else if (path.endsWith('/archive')) {
    categories = categories.map((c) => (c.id === id ? { ...c, archived: true } : c))
    return { archived: true, movedTransactions: 2 }
  } else {
    throw new Error(`Unexpected request: ${init.method} ${path}`)
  }
  return undefined
}

const calls = (method: string) =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === method)
    .map(([path, init]) => [path, JSON.parse(init?.body as string)])

/** Carrega na ação de uma linha e devolve o diálogo aberto. */
async function openDialog(action: string) {
  await userEvent.click(await screen.findByRole('button', { name: action }))
  return within(await screen.findByRole('dialog'))
}

const optionNames = async () =>
  (await screen.findAllByRole('option')).map((option) => option.textContent)

beforeEach(() => {
  categories = [
    category('home', 'Casa'),
    category('rent', 'Renda', { parentId: 'home' }),
    category('fun', 'Lazer'),
    category('old', 'Antiga', { archived: true }),
    category('salary', 'Salário', { kind: 'INCOME' }),
  ]
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => fakeApi(path, init) as never)
})

test('separates expenses from income, collapses children and shows the archived ones', async () => {
  renderWithProviders(<CategoryManager />)
  const parent = await screen.findByRole('button', { name: 'Casa' })
  expect(screen.getByText('Renda')).toBeInTheDocument()
  expect(screen.queryByText('Salário')).not.toBeInTheDocument()
  expect(screen.queryByText('Antiga')).not.toBeInTheDocument()

  await userEvent.click(parent)
  expect(parent).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByText('Renda')).not.toBeInTheDocument()

  await userEvent.click(screen.getByRole('switch', { name: 'Mostrar arquivadas' }))
  expect(screen.getByText('Antiga')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Arquivar: Antiga' })).not.toBeInTheDocument()

  await userEvent.click(screen.getByRole('tab', { name: 'Rendimento' }))
  expect(screen.getByText('Salário')).toBeInTheDocument()
})

test('creates a subcategory inside the chosen parent', async () => {
  renderWithProviders(<CategoryManager />)
  const dialog = await openDialog('Nova subcategoria: Lazer')
  expect(dialog.getByRole('combobox', { name: 'Categoria-mãe' })).toHaveTextContent('Lazer')
  await userEvent.type(dialog.getByLabelText('Nome'), 'Cinema')
  await userEvent.click(dialog.getByRole('button', { name: 'Criar categoria' }))

  expect(await screen.findByText('Cinema')).toBeInTheDocument()
  expect(calls('POST')).toEqual([
    ['/categories', { name: 'Cinema', kind: 'EXPENSE', parentId: 'fun' }],
  ])
  // não há 3.º nível
  expect(screen.queryByRole('button', { name: 'Nova subcategoria: Cinema' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Nova subcategoria: Lazer' })).toHaveFocus()
})

test('a name already used in the same place is shown on the name field', async () => {
  renderWithProviders(<CategoryManager />)
  const dialog = await openDialog('Nova subcategoria: Lazer')
  await userEvent.type(dialog.getByLabelText('Nome'), 'Cinema')
  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({ title: 'Conflict', status: 409, code: 'CATEGORY_NAME_TAKEN' }),
  )
  await userEvent.click(dialog.getByRole('button', { name: 'Criar categoria' }))
  expect(
    await dialog.findByText('Já existe uma subcategoria com este nome aqui.'),
  ).toBeInTheDocument()
  expect(dialog.getByLabelText('Nome')).toHaveAttribute('aria-invalid', 'true')
})

test('changing the kind of a new category clears the parent', async () => {
  renderWithProviders(<CategoryManager />)
  const dialog = await openDialog('Nova subcategoria: Lazer')
  await userEvent.click(dialog.getByRole('radio', { name: 'Rendimento' }))
  expect(dialog.getByRole('combobox')).toHaveTextContent('Nenhuma')
  await userEvent.type(dialog.getByLabelText('Nome'), 'Prémios')
  await userEvent.click(dialog.getByRole('button', { name: 'Criar categoria' }))
  await waitFor(() =>
    expect(calls('POST')).toEqual([
      ['/categories', { name: 'Prémios', kind: 'INCOME', parentId: null }],
    ]),
  )
})

test('moves a subcategory to the top, sending parentId null', async () => {
  renderWithProviders(<CategoryManager />)
  const dialog = await openDialog('Editar: Renda')
  expect(dialog.getByLabelText('Tipo')).toBeDisabled()
  await userEvent.click(dialog.getByRole('combobox', { name: 'Categoria-mãe' }))
  expect(await optionNames()).toEqual(['Nenhuma (categoria de topo)', 'Casa', 'Lazer'])
  await userEvent.click(screen.getByRole('option', { name: /^Nenhuma/ }))
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar' }))
  await waitFor(() =>
    expect(calls('PATCH')).toEqual([['/categories/rent', { name: 'Renda', parentId: null }]]),
  )
})

test('a category with children cannot move, and the API error stays in the form', async () => {
  renderWithProviders(<CategoryManager />)
  const dialog = await openDialog('Editar: Casa')
  expect(dialog.getByRole('combobox', { name: 'Categoria-mãe' })).toBeDisabled()
  expect(dialog.getByText(/Esta categoria tem subcategorias/)).toBeInTheDocument()

  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({ title: 'Unprocessable', status: 422, detail: 'Maximum depth is 2.' }),
  )
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar' }))
  expect(
    await dialog.findByText('Uma subcategoria não pode ter subcategorias.'),
  ).toBeInTheDocument()
  expect(calls('PATCH')).toEqual([['/categories/home', { name: 'Casa' }]])
})

test('archives and moves the transactions to another category of the same kind', async () => {
  renderWithProviders(<CategoryManager />)
  const dialog = await openDialog('Arquivar: Renda')
  await userEvent.click(dialog.getByRole('combobox', { name: 'Mover transações para…' }))
  expect(await optionNames()).toEqual([
    'Não mover (as transações ficam aqui e as recorrências em pausa)',
    'Casa',
    'Lazer',
  ])
  await userEvent.click(screen.getByRole('option', { name: 'Lazer' }))
  await userEvent.click(dialog.getByRole('button', { name: 'Arquivar e mover' }))

  await waitFor(() => expect(screen.queryByText('Renda')).not.toBeInTheDocument())
  expect(calls('POST')).toEqual([['/categories/rent/archive', { reassignToCategoryId: 'fun' }]])
})

test('explains why a category with active children cannot be archived', async () => {
  renderWithProviders(<CategoryManager />)
  const dialog = await openDialog('Arquivar: Casa')
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Conflict', status: 409 }))
  await userEvent.click(dialog.getByRole('button', { name: 'Arquivar' }))
  expect(await dialog.findByText('Arquiva ou move primeiro as subcategorias.')).toBeInTheDocument()
  expect(calls('POST')).toEqual([['/categories/home/archive', {}]])
})

test('an archived category can be reactivated', async () => {
  renderWithProviders(<CategoryManager />)
  await userEvent.click(await screen.findByRole('switch', { name: 'Mostrar arquivadas' }))
  await userEvent.click(screen.getByRole('button', { name: 'Reativar: Antiga' }))

  expect(await screen.findByRole('button', { name: 'Arquivar: Antiga' })).toBeInTheDocument()
  expect(screen.queryByText('Arquivada')).toBeNull()
  expect(vi.mocked(apiFetch)).toHaveBeenCalledWith('/categories/old/unarchive', { method: 'POST' })
})

test.each([
  [
    { status: 409, code: 'CATEGORY_NAME_TAKEN' },
    'Já existe uma categoria com este nome. Muda o nome de uma delas e tenta de novo.',
  ],
  [{ status: 422, detail: 'Parent is archived.' }, 'Reativa primeiro a categoria-mãe.'],
])('says why a category cannot be reactivated (%o)', async (problem, text) => {
  const error = vi.spyOn(toast, 'error')
  renderWithProviders(<CategoryManager />)
  await userEvent.click(await screen.findByRole('switch', { name: 'Mostrar arquivadas' }))
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Error', ...problem }))
  await userEvent.click(screen.getByRole('button', { name: 'Reativar: Antiga' }))
  await waitFor(() => expect(error).toHaveBeenCalledWith(text))
})
