import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch, ApiError } from '@/lib/api'
import { RecurrencesPage } from './RecurrencesPage'
import { RESUME_HINT } from './RuleActions'
import type { RecurrenceRule } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

const rule = (id: string, rest: Partial<RecurrenceRule> = {}): RecurrenceRule => ({
  id,
  accountId: 'a1',
  accountName: 'Conta à ordem',
  categoryId: 'c1',
  categoryName: 'Casa',
  type: 'EXPENSE',
  amount: '650.00',
  currency: 'EUR',
  description: id,
  frequency: 'MONTHLY',
  intervalCount: 1,
  dayOfMonth: 1,
  startDate: '2026-01-01',
  endDate: null,
  nextOccurrenceDate: '2027-04-01',
  status: 'ACTIVE',
  ...rest,
})

const desktopWidth = window.innerWidth
let rules: RecurrenceRule[]

/** API em memória: guarda as alterações para a lista seguinte já as trazer. */
function fakeApi(path: string, init: RequestInit = {}): unknown {
  if (path === '/me') return { timezone: 'Europe/Lisbon', locale: 'pt-PT', baseCurrency: 'EUR' }
  if (path === '/accounts?includeArchived=true') {
    return [{ id: 'a1', name: 'Conta à ordem', type: 'CHECKING', currency: 'EUR', archived: false }]
  }
  if (path === '/categories?includeArchived=true') {
    return [
      { id: 'c1', name: 'Casa', kind: 'EXPENSE', parentId: null, archived: false },
      { id: 'c2', name: 'Salário', kind: 'INCOME', parentId: null, archived: false },
    ]
  }
  if (path === '/recurrence-rules' && !init.method) return rules
  const id = decodeURIComponent(path.split('/')[2] ?? '')
  const set = (patch: Partial<RecurrenceRule>) => {
    rules = rules.map((r) => (r.id === id ? { ...r, ...patch } : r))
  }
  if (path.endsWith('/pause')) set({ status: 'PAUSED' })
  else if (path.endsWith('/resume')) set({ status: 'ACTIVE' })
  else if (init.method === 'PATCH') set(JSON.parse(init.body as string))
  else throw new Error(`Unexpected request: ${init.method} ${path}`)
  return {}
}

const calls = (method: string) =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === method)
    .map(([path, init]) => [path, init?.body ? JSON.parse(init.body as string) : undefined])

const renderPage = () =>
  renderWithProviders(
    <TooltipProvider>
      <RecurrencesPage />
    </TooltipProvider>,
    '/recurrences',
  )

const row = async (name: RegExp) => within(await screen.findByRole('row', { name }))

beforeEach(() => {
  rules = [
    rule('Vencimento', {
      type: 'INCOME',
      amount: '1450.00',
      categoryName: 'Salário',
      dayOfMonth: 11,
      nextOccurrenceDate: '2027-04-11',
    }),
    rule('Renda'),
    rule('Spotify', { amount: '10.99', status: 'PAUSED', dayOfMonth: 20 }),
    rule('Curso de inglês', { status: 'ENDED', nextOccurrenceDate: null, endDate: '2026-02-01' }),
  ]
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => fakeApi(path, init) as never)
})

afterEach(() => {
  window.innerWidth = desktopWidth
})

test('lists the rules with their frequency, next date, status and signed amount', async () => {
  renderPage()
  const income = await row(/Vencimento/)
  expect(income.getByText('Mensal · dia 11')).toBeInTheDocument()
  expect(income.getByText(/^11 abr/)).toBeInTheDocument()
  expect(income.getByText('Ativa')).toBeInTheDocument()
  expect(income.getByText(/^\+ 1 450,00/)).toHaveClass('text-sucesso-texto')
  expect(income.getByText('Salário')).toBeInTheDocument()

  const paused = await row(/Spotify/)
  expect(paused.getByText('Pausada')).toBeInTheDocument()
  expect(paused.getByText('—')).toBeInTheDocument() // sem próxima data enquanto está pausada
  expect(paused.getByText(/^− 10,99/)).toHaveClass('text-erro-texto')

  const ended = await row(/Curso de inglês/)
  expect(ended.getByText('Terminada')).toBeInTheDocument()
  expect(ended.queryByRole('button')).toBeNull()
})

test('filters by status with the tabs', async () => {
  renderPage()
  await screen.findByRole('table')
  await userEvent.click(screen.getByRole('tab', { name: 'Pausadas' }))
  expect(screen.getByRole('tab', { name: 'Pausadas' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getAllByRole('row')).toHaveLength(2) // cabeçalho + Spotify
  expect(screen.getByRole('row', { name: /Spotify/ })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('tab', { name: 'Terminadas' }))
  expect(screen.getByRole('row', { name: /Curso de inglês/ })).toBeInTheDocument()
  expect(screen.queryByRole('row', { name: /Renda/ })).toBeNull()

  await userEvent.click(screen.getByRole('tab', { name: 'Todas' }))
  expect(screen.getAllByRole('row')).toHaveLength(5)
})

test('shows a message when a filter has nothing', async () => {
  rules = rules.filter((r) => r.status !== 'PAUSED')
  renderPage()
  await screen.findByRole('table')
  await userEvent.click(screen.getByRole('tab', { name: 'Pausadas' }))
  expect(screen.getByText('Não há recorrências pausadas')).toBeInTheDocument()
})

/** Pausar e Retomar pedem confirmação: carrega no botão do diálogo. */
async function confirm(title: string, button: string) {
  const dialog = await screen.findByRole('alertdialog', { name: title })
  await userEvent.click(within(dialog).getByRole('button', { name: button }))
}

test('pauses and resumes', async () => {
  renderPage()
  await userEvent.click((await row(/Renda/)).getByRole('button', { name: 'Pausar: Renda' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Pausar "Renda"?' })
  expect(dialog).toHaveAccessibleDescription(/^Mensal, dia 1 · −\s650,00\s€$/)
  expect(dialog).toHaveTextContent('Deixamos de criar transações a partir de agora.')
  await confirm('Pausar "Renda"?', 'Pausar')
  const resume = await (await row(/Renda/)).findByRole('button', { name: 'Retomar: Renda' })
  expect((await row(/Renda/)).getByText('Pausada')).toBeInTheDocument()

  await userEvent.hover(resume)
  expect(await screen.findByRole('tooltip')).toHaveTextContent(RESUME_HINT)

  await userEvent.click(resume)
  expect(await screen.findByRole('alertdialog', { name: 'Retomar "Renda"?' })).toHaveTextContent(
    'Não criamos as transações do tempo em que esteve em pausa.',
  )
  await confirm('Retomar "Renda"?', 'Retomar')
  expect(await (await row(/Renda/)).findByRole('button', { name: 'Pausar: Renda' })).toBeVisible()
  expect(calls('POST')).toEqual([
    ['/recurrence-rules/Renda/pause', undefined],
    ['/recurrence-rules/Renda/resume', undefined],
  ])
})

test('a rule that already changed in another tab reloads the list', async () => {
  renderPage()
  const pause = (await row(/Renda/)).getByRole('button', { name: 'Pausar: Renda' })
  rules = rules.map((r) => (r.id === 'Renda' ? { ...r, status: 'PAUSED' as const } : r))
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Conflict', status: 409 }))
  await userEvent.click(pause)
  await confirm('Pausar "Renda"?', 'Pausar')
  expect(await (await row(/Renda/)).findByText('Pausada')).toBeInTheDocument()
})

test('edits only what can change and sends only what changed', async () => {
  renderPage()
  const edit = (await row(/Renda/)).getByRole('button', { name: 'Editar: Renda' })
  await userEvent.click(edit)
  const dialog = within(await screen.findByRole('dialog', { name: 'Editar recorrência' }))
  expect(dialog.getByLabelText('Conta')).toBeDisabled()
  expect(dialog.getByLabelText('Frequência')).toHaveValue('Mensal · dia 1')
  expect(dialog.getByRole('radio', { name: 'Receita' })).toBeDisabled()
  expect(dialog.getByLabelText('Montante')).toHaveValue('650,00')

  await userEvent.clear(dialog.getByLabelText('Montante'))
  await userEvent.type(dialog.getByLabelText('Montante'), '700')
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(calls('PATCH')).toEqual([['/recurrence-rules/Renda', { amount: '700' }]])
  await waitFor(() => expect(edit).toHaveFocus())
})

test('says so when there are no rules yet', async () => {
  rules = []
  renderPage()
  expect(await screen.findByText('Ainda não tens transações recorrentes')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Nova recorrência' })).toHaveLength(2)
})

test('shows an error with a retry', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path === '/recurrence-rules') throw new ApiError({ title: 'Error', status: 500 })
    return fakeApi(path, init) as never
  })
  renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Não foi possível carregar as recorrências',
  )
})

test('on mobile each rule is a list item with a menu', async () => {
  window.innerWidth = 375
  renderPage()
  const item = within((await screen.findByText('Renda')).closest('li')!)
  expect(item.getByText(/Mensal · dia 1 · próxima 01 abr/)).toBeInTheDocument()
  expect(screen.queryByRole('table')).toBeNull()
  await userEvent.click(item.getByRole('button', { name: 'Ações de Renda' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Pausar' }))
  await confirm('Pausar "Renda"?', 'Pausar')
  await waitFor(() => expect(calls('POST')).toEqual([['/recurrence-rules/Renda/pause', undefined]]))
})

test.each([
  [422, 'Account is archived.', /^A conta desta recorrência está arquivada\. Reativa-a nas Contas/],
  [
    422,
    'Category is archived.',
    /^A categoria desta recorrência está arquivada\. Escolhe outra em Editar/,
  ],
  [404, 'Recurrence rule not found.', /^Já não existe\./],
])('resuming a rule that cannot be resumed says why (%i %s)', async (status, detail, text) => {
  const error = vi.spyOn(toast, 'error')
  rules = rules.map((r) => (r.id === 'Renda' ? { ...r, status: 'PAUSED' as const } : r))
  renderPage()
  await userEvent.click((await row(/Renda/)).getByRole('button', { name: 'Retomar: Renda' }))
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Error', status, detail }))
  await confirm('Retomar "Renda"?', 'Retomar')
  await waitFor(() => expect(error).toHaveBeenCalledWith(expect.stringMatching(text)))
})
