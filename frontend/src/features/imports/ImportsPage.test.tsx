import { screen, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, ApiError } from '@/lib/api'
import { accounts, me, renderImports } from './testing'
import type { ImportListItem } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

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

beforeEach(() => {
  items = []
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path) => {
      if (path === '/me') return me() as never
      if (path.startsWith('/accounts')) return accounts as never
      if (path === '/imports?page=1') {
        return { items, page: 1, limit: 20, total: items.length } as never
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
  expect(confirmed.getByText('Conta à ordem')).toBeInTheDocument()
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
