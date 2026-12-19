import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { Period } from '@/features/period/period'
import { apiFetch } from '@/lib/api'
import type { CategoryReport, CategoryReportType } from './types'

/**
 * Os totais por categoria do período. A chave começa por `reports`: criar ou estornar
 * transações invalida-a com o resto (lib/invalidate-ledger).
 */
export const useCategoryReport = (period: Period, type: CategoryReportType) =>
  useQuery({
    queryKey: ['reports', 'categories', period, type],
    queryFn: () =>
      apiFetch<CategoryReport>(`/reports/categories?${new URLSearchParams({ ...period, type })}`),
    placeholderData: keepPreviousData,
  })
