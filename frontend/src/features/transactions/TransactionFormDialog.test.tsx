import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Account } from '@/features/accounts/types'
import { renderWithProviders } from '@/features/auth/test-utils'
import type { Category } from '@/features/categories/tree'
import { apiFetch, ApiError } from '@/lib/api'
import { TransactionFormDialog } from './TransactionFormDialog'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const accounts = [
  { id: 'a1', name: 'Conta à ordem', type: 'CHECKING', currency: 'EUR', archived: false },
] as Account[]
const categories: Category[] = [
  { id: 'c1', name: 'Casa', kind: 'EXPENSE', parentId: null, archived: false },
]

let ruleFailures: number

function fakeApi(path: string, init: RequestInit = {}): unknown {
  if (path === '/me') return { timezone: 'Europe/Lisbon', locale: 'pt-PT', baseCurrency: 'EUR' }
  if (path === '/transactions') return { id: 't1', ...JSON.parse(init.body as string) }
  if (path === '/recurrence-rules') {
    if (ruleFailures-- > 0) throw new ApiError({ title: 'Error', status: 500 })
    return { id: 'r1' }
  }
  throw new Error(`Unexpected request: ${init.method} ${path}`)
}

const callsTo = (path: string) =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([p, init]) => p === path && init?.method === 'POST')
    .map(([, init]) => JSON.parse(init!.body as string))

const onOpenChange = vi.fn()

beforeEach(() => {
  ruleFailures = 0
  onOpenChange.mockReset()
  vi.mocked(toast.success).mockReset()
  vi.mocked(toast.error).mockReset()
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => fakeApi(path, init) as never)
})

async function fillAndSubmit({ repeat }: { repeat: boolean }) {
  renderWithProviders(
    <TransactionFormDialog
      accounts={accounts}
      categories={categories}
      open
      onOpenChange={onOpenChange}
      onCloseAutoFocus={() => {}}
    />,
  )
  const dialog = within(await screen.findByRole('dialog', { name: 'Nova transação' }))
  await userEvent.type(dialog.getByLabelText('Montante'), '650')
  fireEvent.change(dialog.getByLabelText('Data'), { target: { value: '2026-01-31' } })
  await userEvent.click(dialog.getByRole('combobox', { name: 'Categoria' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Casa' }))
  await userEvent.type(dialog.getByLabelText('Descrição'), 'Renda')
  if (repeat) await userEvent.click(dialog.getByRole('switch', { name: 'Repetir todos os meses' }))
  await userEvent.click(dialog.getByRole('button', { name: 'Guardar transação' }))
  return dialog
}

test('creates the transaction, then a monthly rule that starts next month', async () => {
  await fillAndSubmit({ repeat: true })
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))

  const transaction = {
    type: 'EXPENSE',
    accountId: 'a1',
    categoryId: 'c1',
    amount: '650',
    date: '2026-01-31',
    description: 'Renda',
  }
  expect(callsTo('/transactions')).toEqual([transaction])
  // começa em fevereiro (último dia) e volta ao dia 31 em março: janeiro não aparece duas vezes
  expect(callsTo('/recurrence-rules')).toEqual([
    {
      type: 'EXPENSE',
      accountId: 'a1',
      categoryId: 'c1',
      amount: '650',
      description: 'Renda',
      frequency: 'MONTHLY',
      intervalCount: 1,
      startDate: '2026-02-28',
      dayOfMonth: 31,
    },
  ])
  // um só aviso para os dois pedidos
  expect(toast.success).toHaveBeenCalledTimes(1)
  expect(toast.success).toHaveBeenCalledWith('Transação guardada. Repete-se todos os meses.')
})

test('without the option, only the transaction is created', async () => {
  await fillAndSubmit({ repeat: false })
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  expect(callsTo('/transactions')).toHaveLength(1)
  expect(callsTo('/recurrence-rules')).toEqual([])
  expect(toast.success).toHaveBeenCalledWith('Transação guardada.')
})

test('if the rule fails, retrying does not create another transaction', async () => {
  ruleFailures = 1
  const dialog = await fillAndSubmit({ repeat: true })

  expect(
    await dialog.findByText('A transação ficou guardada, mas a recorrência não.'),
  ).toBeInTheDocument()
  expect(dialog.queryByRole('button', { name: 'Guardar transação' })).toBeNull()
  expect(onOpenChange).not.toHaveBeenCalled()

  await userEvent.click(dialog.getByRole('button', { name: 'Tentar criar a recorrência' }))
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  expect(callsTo('/transactions')).toHaveLength(1)
  expect(callsTo('/recurrence-rules')).toHaveLength(2)
  expect(toast.success).toHaveBeenCalledTimes(1)
  expect(toast.success).toHaveBeenCalledWith('Transação guardada. Repete-se todos os meses.')
})

test('a second failure keeps the retry screen', async () => {
  ruleFailures = 2
  const dialog = await fillAndSubmit({ repeat: true })
  await userEvent.click(await dialog.findByRole('button', { name: 'Tentar criar a recorrência' }))
  await waitFor(() => expect(toast.error).toHaveBeenCalled())
  expect(dialog.getByRole('button', { name: 'Tentar criar a recorrência' })).toBeEnabled()
  expect(callsTo('/transactions')).toHaveLength(1)
  expect(onOpenChange).not.toHaveBeenCalled()
})
