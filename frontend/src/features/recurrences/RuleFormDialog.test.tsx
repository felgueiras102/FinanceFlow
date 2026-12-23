import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch, ApiError } from '@/lib/api'
import { DAY_HELP, RuleFormDialog } from './RuleFormDialog'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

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
  if (path === '/recurrence-rules' && init.method === 'POST') return {}
  throw new Error(`Unexpected request: ${init.method} ${path}`)
}

const posts = () =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === 'POST')
    .map(([path, init]) => [path, JSON.parse(init!.body as string)])

const onOpenChange = vi.fn()

beforeEach(() => {
  onOpenChange.mockReset()
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => fakeApi(path, init) as never)
})

const renderDialog = async () => {
  renderWithProviders(<RuleFormDialog open onOpenChange={onOpenChange} />)
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova recorrência' }))
  // o formulário só aparece com as contas e as categorias
  await dialog.findByLabelText('Descrição')
  return dialog
}

const chooseOption = async (combobox: HTMLElement, name: string) => {
  await userEvent.click(combobox)
  await userEvent.click(await screen.findByRole('option', { name }))
}

const setDate = (input: HTMLElement, value: string) =>
  fireEvent.change(input, { target: { value } })

test('the day of the month and its help show for monthly and yearly rules only', async () => {
  const dialog = await renderDialog()
  expect(dialog.getByRole('combobox', { name: 'Frequência' })).toHaveTextContent('Mensal')
  const day = dialog.getByLabelText('Dia do mês')
  expect(day).toHaveAccessibleDescription(DAY_HELP)

  await chooseOption(dialog.getByRole('combobox', { name: 'Frequência' }), 'Semanal')
  expect(dialog.queryByLabelText('Dia do mês')).toBeNull()
  expect(dialog.queryByText(DAY_HELP)).toBeNull()

  await chooseOption(dialog.getByRole('combobox', { name: 'Frequência' }), 'Anual')
  expect(dialog.getByLabelText('Dia do mês')).toHaveAccessibleDescription(DAY_HELP)
})

test('an end before the start shows an error without calling the API', async () => {
  const dialog = await renderDialog()
  await userEvent.type(dialog.getByLabelText('Descrição'), 'Renda')
  await userEvent.type(dialog.getByLabelText('Montante'), '650')
  await chooseOption(dialog.getByRole('combobox', { name: 'Categoria' }), 'Casa')
  setDate(dialog.getByLabelText('Começa em'), '2027-01-31')
  setDate(dialog.getByLabelText('Termina em'), '2027-01-01')
  await userEvent.click(dialog.getByRole('button', { name: 'Criar recorrência' }))

  expect(await dialog.findByText('Tem de ser igual ou posterior ao início')).toBeVisible()
  expect(dialog.getByLabelText('Termina em')).toHaveAttribute('aria-invalid', 'true')
  expect(posts()).toEqual([])
})

test('sends the numbers as numbers and previews the next dates', async () => {
  const dialog = await renderDialog()
  await userEvent.type(dialog.getByLabelText('Descrição'), 'Renda')
  await userEvent.type(dialog.getByLabelText('Montante'), '650,5')
  await chooseOption(dialog.getByRole('combobox', { name: 'Categoria' }), 'Casa')
  setDate(dialog.getByLabelText('Começa em'), '2027-01-31')
  await userEvent.type(dialog.getByLabelText('Dia do mês'), '31')

  const preview = dialog.getByText('Próximas 3 datas').parentElement!
  expect(
    within(preview)
      .getAllByRole('listitem')
      .map((li) => li.textContent),
  ).toEqual(['31 jan 2027', '28 fev 2027', '31 mar 2027'])

  await userEvent.clear(dialog.getByLabelText('Repetir a cada'))
  await userEvent.type(dialog.getByLabelText('Repetir a cada'), '2')
  expect(within(preview).getAllByRole('listitem')[1]).toHaveTextContent('31 mar 2027')

  await userEvent.click(dialog.getByRole('button', { name: 'Criar recorrência' }))
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  expect(posts()).toEqual([
    [
      '/recurrence-rules',
      {
        type: 'EXPENSE',
        accountId: 'a1',
        categoryId: 'c1',
        amount: '650.5',
        description: 'Renda',
        frequency: 'MONTHLY',
        intervalCount: 2,
        dayOfMonth: 31,
        startDate: '2027-01-31',
      },
    ],
  ])
})

test('a day left over from a monthly rule is not sent with a weekly one', async () => {
  const dialog = await renderDialog()
  await userEvent.type(dialog.getByLabelText('Descrição'), 'Ginásio')
  await userEvent.type(dialog.getByLabelText('Montante'), '10')
  await chooseOption(dialog.getByRole('combobox', { name: 'Categoria' }), 'Casa')
  await userEvent.type(dialog.getByLabelText('Dia do mês'), '31')
  await chooseOption(dialog.getByRole('combobox', { name: 'Frequência' }), 'Semanal')
  expect(dialog.getByText('semana')).toBeInTheDocument() // a unidade do intervalo

  await userEvent.click(dialog.getByRole('button', { name: 'Criar recorrência' }))
  await waitFor(() => expect(posts()).toHaveLength(1))
  const [, body] = posts()[0]
  expect(body).toMatchObject({ frequency: 'WEEKLY', intervalCount: 1 })
  expect(body).not.toHaveProperty('dayOfMonth')
})

test('changing the type clears the category', async () => {
  const dialog = await renderDialog()
  await chooseOption(dialog.getByRole('combobox', { name: 'Categoria' }), 'Casa')
  await userEvent.click(dialog.getByRole('radio', { name: 'Receita' }))
  await userEvent.click(dialog.getByRole('combobox', { name: 'Categoria' }))
  const options = await screen.findAllByRole('option')
  expect(options.map((o) => o.textContent)).toEqual(['Salário'])
})

test('says that the accounts failed to load instead of showing an empty list', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path === '/me') return { timezone: 'Europe/Lisbon', locale: 'pt-PT', baseCurrency: 'EUR' }
    if (String(path).startsWith('/accounts')) {
      throw new ApiError({ title: 'Unprocessable', status: 422 })
    }
    return []
  })
  renderWithProviders(<RuleFormDialog open onOpenChange={vi.fn()} />)
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova recorrência' }))
  expect(await dialog.findByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  expect(dialog.queryByLabelText('Descrição')).not.toBeInTheDocument()
})
