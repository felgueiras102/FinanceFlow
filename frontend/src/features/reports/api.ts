import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { Period } from '@/features/period/period'
import { apiFetch } from '@/lib/api'
import type { CategoryReport, CategoryReportResponse, CategoryReportType } from './types'

/** A chave e o nome das transações sem categoria (ex.: importadas sem a escolher). */
export const UNCATEGORIZED = { id: 'uncategorized', name: 'Sem categoria' } as const

/** A API manda as transações sem categoria com `categoryId` e `name` a null: aqui ganham nome. */
export const nameUncategorized = (report: CategoryReportResponse): CategoryReport => ({
  ...report,
  items: report.items.map((item) => ({
    ...item,
    categoryId: item.categoryId ?? UNCATEGORIZED.id,
    name: item.name ?? UNCATEGORIZED.name,
  })),
})

/**
 * Os totais por categoria do período. A chave começa por `reports`: criar ou estornar
 * transações invalida-a com o resto (lib/invalidate-ledger).
 */
export const useCategoryReport = (period: Period, type: CategoryReportType) =>
  useQuery({
    queryKey: ['reports', 'categories', period, type],
    queryFn: async () =>
      nameUncategorized(
        await apiFetch<CategoryReportResponse>(
          `/reports/categories?${new URLSearchParams({ ...period, type })}`,
        ),
      ),
    placeholderData: keepPreviousData,
  })
