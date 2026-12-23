import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, ApiError } from '@/lib/api'
import { accounts, me, renderImports } from './testing'
import type { ImportListItem } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const item = (filename: string, rest: Partial<ImportListItem> = {}): ImportListItem => ({
  id: filename,
  filename,
  accountId: 'a1',
  status: 'CONFIRMED',
  createdAt: '2026-03-02T18:20:00Z',
  totalRows: 42,
  valid: 39,
  invalid: 0,
  duplicate: 3,
  imported: 39,
  ...rest,
})

let items: ImportListItem[]
let onDelete: (path: string) => unknown

beforeEach(() => {
  items = []
  onDelete = () => {
    throw new Error('Unexpected DELETE')
  }
  vi.mocked(toast.success).mockReset()
  vi.mocked(toast.error).mockReset()
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init = {}) => {
      if (path === '/me') return me() as never
      if (path.startsWith('/accounts')) return accounts as never
      if (init.method === 'DELETE') return onDelete(path) as never
      if (path.startsWith('/imports?page=')) {
        const page = Number(path.split('=')[1])
        const slice = items.slice((page - 1) * 20, page * 20)
        return { items: slice, page, limit: 20, total: items.length } as never
      }
      throw new Error(`Unexpected request: ${path}`)
    })
})

test('says so when nothing was imported yet', async () => {
  renderImports('/imports')
  expect(await screen.findByText('Ainda não importaste nenhum extrato')).toBeInTheDocument()
  expect(screen.getAllByRole('link', { name: 'Importar extrato' })).toHaveLength(2)
  expect(screen.getByText(/O que não confirmares em 24 horas expira/)).toBeInTheDocument()
})

test('lists the imports with their status and what can be done with each', async () => {
  items = [
    item('extrato_cgd_marco_2026.csv'),
    item('visa_fevereiro.csv', { status: 'VALIDATED', totalRows: 27, imported: 0 }),
    item('extrato_janeiro.csv', { status: 'EXPIRED', totalRows: 61, imported: 0 }),
  ]
  renderImports('/imports')
  const row = async (name: RegExp) => within(await screen.findByRole('row', { name }))

  const confirmed = await row(/extrato_cgd_marco_2026/)
  expect(confirmed.getByRole('cell', { name: 'Conta à ordem' })).toBeInTheDocument()
  expect(confirmed.getByText('Confirmada')).toBeInTheDocument()
  expect(confirmed.getByText('39')).toBeInTheDocument()
  expect(confirmed.getByRole('link', { name: 'Ver: extrato_cgd_marco_2026.csv' })).toHaveAttribute(
    'href',
    '/imports/extrato_cgd_marco_2026.csv',
  )

  const pending = await row(/visa_fevereiro/)
  expect(pending.getByText('Por confirmar')).toBeInTheDocument()
  expect(pending.getByText('—')).toBeInTheDocument() // ainda nada importado
  expect(pending.getByRole('link', { name: 'Continuar: visa_fevereiro.csv' })).toBeVisible()

  const expired = await row(/extrato_janeiro/)
  expect(expired.getByText('Expirada')).toBeInTheDocument()
  expect(expired.queryByRole('link')).toBeNull()

  // só uma por confirmar se pode descartar
  expect(pending.getByRole('button', { name: 'Descartar: visa_fevereiro.csv' })).toBeVisible()
  expect(confirmed.queryByRole('button', { name: /Descartar/ })).toBeNull()
  expect(expired.queryByRole('button', { name: /Descartar/ })).toBeNull()
})

test('discards a pending import after confirming, and it leaves the list', async () => {
  items = [
    item('extrato_cgd_marco_2026.csv'),
    item('visa_fevereiro.csv', { status: 'UPLOADED', imported: 0 }),
  ]
  onDelete = () => {
    items = items.filter((i) => i.id !== 'visa_fevereiro.csv')
    return undefined
  }
  renderImports('/imports')

  await userEvent.click(
    await screen.findByRole('button', { name: 'Descartar: visa_fevereiro.csv' }),
  )
  const dialog = await screen.findByRole('alertdialog', { name: 'Descartar esta importação?' })
  expect(dialog).toHaveTextContent(
    'As linhas lidas do ficheiro deixam de estar disponíveis. Nada foi registado nas contas.',
  )
  await userEvent.click(within(dialog).getByRole('button', { name: 'Descartar' }))

  await waitFor(() => expect(screen.queryByRole('row', { name: /visa_fevereiro/ })).toBeNull())
  expect(screen.getByRole('row', { name: /extrato_cgd_marco_2026/ })).toBeInTheDocument()
  expect(apiFetch).toHaveBeenCalledWith('/imports/visa_fevereiro.csv', { method: 'DELETE' })
  expect(toast.success).toHaveBeenCalledWith('Importação descartada.')
})

test('cancelling the dialog keeps the import', async () => {
  items = [item('visa_fevereiro.csv', { status: 'VALIDATED', imported: 0 })]
  renderImports('/imports')

  await userEvent.click(
    await screen.findByRole('button', { name: 'Descartar: visa_fevereiro.csv' }),
  )
  await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))

  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(screen.getByRole('row', { name: /visa_fevereiro/ })).toBeInTheDocument()
  expect(vi.mocked(apiFetch).mock.calls.filter(([, init]) => init?.method)).toEqual([])
})

test('an import confirmed meanwhile is not discarded, and the list shows it confirmed', async () => {
  items = [item('visa_fevereiro.csv', { status: 'VALIDATED', imported: 0 })]
  onDelete = () => {
    items = [item('visa_fevereiro.csv')]
    throw new ApiError({
      title: 'Conflict',
      status: 409,
      detail: 'This import is already confirmed.',
      code: 'IMPORT_ALREADY_CONFIRMED',
    })
  }
  renderImports('/imports')

  await userEvent.click(
    await screen.findByRole('button', { name: 'Descartar: visa_fevereiro.csv' }),
  )
  await userEvent.click(await screen.findByRole('button', { name: 'Descartar' }))

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith(
      'Esta importação já foi confirmada e as transações estão na conta. Já não pode ser descartada.',
    ),
  )
  const row = within(await screen.findByRole('row', { name: /visa_fevereiro/ }))
  expect(await row.findByText('Confirmada')).toBeInTheDocument()
  expect(row.queryByRole('button', { name: /Descartar/ })).toBeNull()
})

test('shows an error with a retry', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path === '/me') return me() as never
    if (path.startsWith('/accounts')) return accounts as never
    throw new ApiError({ title: 'Error', status: 500 })
  })
  renderImports('/imports')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Não foi possível carregar as importações',
  )
})

test('a page past the end offers to go back to the first one', async () => {
  items = Array.from({ length: 21 }, (_, i) => item(`extrato_${i + 1}.csv`))
  renderImports('/imports?page=99')
  expect(await screen.findByText('Esta página já não tem importações')).toBeInTheDocument()
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByText(/Página 99/)).toBeNull()

  await userEvent.click(screen.getByRole('button', { name: 'Ir para a primeira página' }))
  expect(await screen.findByRole('row', { name: /extrato_1\.csv/ })).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/imports$/)
})

test('a page number that the API would reject opens the first one', async () => {
  items = [item('extrato.csv')]
  renderImports('/imports?page=9999999')
  expect(await screen.findByRole('row', { name: /extrato\.csv/ })).toBeInTheDocument()
})

test('discarding the only import of the last page does not leave an empty table', async () => {
  items = Array.from({ length: 21 }, (_, i) =>
    item(`extrato_${i + 1}.csv`, i === 20 ? { status: 'VALIDATED', imported: 0 } : {}),
  )
  onDelete = () => {
    items = items.slice(0, 20)
    return undefined
  }
  renderImports('/imports?page=2')
  await userEvent.click(await screen.findByRole('button', { name: 'Descartar: extrato_21.csv' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Descartar' }))
  expect(
    await screen.findByRole('button', { name: 'Ir para a primeira página' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('table')).toBeNull()
})
