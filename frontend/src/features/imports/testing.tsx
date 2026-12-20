import { Route, Routes } from 'react-router'
import { renderWithProviders } from '@/features/auth/test-utils'
import { ImportsPage } from './ImportsPage'
import { ImportWizard } from './ImportWizard'
import { LocationProbe } from './LocationProbe'
import type { ImportBatch, ImportRow } from './types'

/** Só para os testes: lotes, linhas e a sessão falsos, e o assistente com as rotas verdadeiras. */

export const me = (rest: Record<string, unknown> = {}) => ({
  id: 'u1',
  email: 'ana.silva@example.test',
  emailVerified: true,
  timezone: 'Europe/Lisbon',
  locale: 'pt-PT',
  baseCurrency: 'EUR',
  createdAt: '2025-01-15T10:00:00+00:00',
  ...rest,
})

export const accounts = [
  { id: 'a1', name: 'Conta à ordem', type: 'CHECKING', currency: 'EUR', archived: false },
]

export const categories = [
  { id: 'c-super', name: 'Supermercado', kind: 'EXPENSE', parentId: null, archived: false },
  { id: 'c-casa', name: 'Casa', kind: 'EXPENSE', parentId: null, archived: false },
  { id: 'c-old', name: 'Antiga', kind: 'EXPENSE', parentId: null, archived: true },
  { id: 'c-sal', name: 'Salário', kind: 'INCOME', parentId: null, archived: false },
]

export const importRow = (rowNumber: number, rest: Partial<ImportRow> = {}): ImportRow => ({
  id: `r${rowNumber}`,
  rowNumber,
  date: '2026-02-02',
  amount: '-23.48',
  description: `LINHA ${rowNumber}`,
  status: 'VALID',
  errorCode: null,
  errorMessage: null,
  forced: false,
  raw: ['02/02/2026', `LINHA ${rowNumber}`, '-23,48'],
  categoryId: null,
  categorySuggested: false,
  ...rest,
})

export const batch = (rest: Partial<ImportBatch> = {}): ImportBatch => ({
  id: '0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01',
  status: 'VALIDATED',
  filename: 'extrato_cgd_fevereiro_2026.csv',
  accountId: 'a1',
  createdAt: '2026-03-12T10:14:00+00:00',
  confirmedAt: null,
  encoding: 'UTF-8',
  delimiter: ';',
  mapping: {
    dateColumn: 0,
    descriptionColumn: 1,
    amountColumn: 2,
    dateFormat: 'd/m/Y',
    decimalSeparator: ',',
    hasHeader: true,
  },
  summary: {
    total: 6,
    valid: 2,
    invalid: 2,
    duplicate: 1,
    skipped: 1,
    imported: 0,
    uncategorized: 1,
    inflow: '80.00',
    outflow: '103.48',
    net: '-23.48',
    firstDate: '2026-02-02',
    lastDate: '2026-02-07',
  },
  rows: { items: [], page: 1, limit: 50, total: 0 },
  ...rest,
})

export function renderImports(url: string) {
  renderWithProviders(
    <>
      <Routes>
        <Route path="/imports" element={<ImportsPage />} />
        <Route path="/imports/new" element={<ImportWizard />} />
        <Route path="/imports/:id" element={<ImportWizard />} />
        <Route path="*" element={<p>Outra página</p>} />
      </Routes>
      <LocationProbe />
    </>,
    url,
  )
}
