import type { ReactNode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import { useArchiveAccount, useCreateAccount, useUpdateAccount } from '@/features/accounts/api'
import { useCreateBudget } from '@/features/budgets/api'
import { useArchiveCategory, useUpdateCategory } from '@/features/categories/api'
import { useCreateGoal } from '@/features/goals/api'
import { useUpdateSettings } from '@/features/settings/api'
import { apiFetch } from '@/lib/api'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

/** As chaves verdadeiras das leituras da app. */
const KEYS = [
  'accounts',
  'budgets',
  'categories',
  'dashboard',
  'imports',
  'me',
  'recurrence-rules',
  'reports',
  'savings-goals',
  'transactions',
  'transfers',
]

beforeEach(() => {
  vi.mocked(apiFetch)
    .mockReset()
    .mockResolvedValue({ movedTransactions: 0 } as never)
})

/** Faz a gravação com tudo em cache e devolve o que ficou por voltar a pedir. */
async function staleAfter<V>(
  useHook: () => { mutateAsync: (variables: V) => Promise<unknown> },
  variables: V,
) {
  const qc = new QueryClient()
  for (const key of KEYS) qc.setQueryData([key], {})
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(useHook, { wrapper })
  await act(() => result.current.mutateAsync(variables))
  return KEYS.filter((key) => qc.getQueryState([key])?.isInvalidated)
}

test('creating, editing or archiving an account refreshes everything that shows accounts', async () => {
  const expected = expect.arrayContaining([
    'accounts',
    'dashboard',
    'recurrence-rules',
    'reports',
    'savings-goals',
    'transactions',
    'transfers',
  ])
  const body = { name: 'Conta', type: 'CHECKING' as const }
  expect(
    await staleAfter(useCreateAccount, {
      ...body,
      openingBalance: '10.00',
      openingDate: '2026-01-01',
    }),
  ).toEqual(expected)
  expect(await staleAfter(useUpdateAccount, { id: 'a1', ...body })).toEqual(expected)
  expect(await staleAfter(useArchiveAccount, 'a1')).toEqual(expected)
})

test('another base currency refreshes everything except the session, which is already new', async () => {
  const others = KEYS.filter((key) => key !== 'me')
  expect(await staleAfter(useUpdateSettings, { baseCurrency: 'USD' })).toEqual(others)
  expect(await staleAfter(useUpdateSettings, { timezone: 'Europe/Madrid' })).toEqual(others)
  // o idioma só muda a forma de escrever: os dados são os mesmos
  expect(await staleAfter(useUpdateSettings, { locale: 'en-GB' })).toEqual([])
})

test('a renamed, moved or archived category refreshes everything that shows categories', async () => {
  const expected = [
    'budgets',
    'categories',
    'dashboard',
    'recurrence-rules',
    'reports',
    'transactions',
  ]
  expect(await staleAfter(useUpdateCategory, { id: 'c1', name: 'Casa' })).toEqual(expected)
  expect(await staleAfter(useArchiveCategory, { id: 'c1' })).toEqual(expected)
})

test('the first account, budget or goal locks the base currency, which comes in the session', async () => {
  expect(
    await staleAfter(useCreateAccount, {
      name: 'Conta',
      type: 'CHECKING',
      openingBalance: '10.00',
      openingDate: '2026-01-01',
    }),
  ).toContain('me')
  expect(
    await staleAfter(useCreateBudget, { categoryId: 'c1', month: '2026-12', limit: '10.00' }),
  ).toContain('me')
  expect(
    await staleAfter(useCreateGoal, { name: 'Férias', targetAmount: '100.00' } as never),
  ).toContain('me')
})
