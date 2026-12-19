import type { Period } from '@/features/period/period'

export type CategoryReportType = 'EXPENSE' | 'INCOME'

/** Uma categoria e a sua parte no total: `percent` é do total geral, com 1 casa ("55.6"). */
export type CategoryShare = {
  categoryId: string
  name: string
  total: string
  percent: string
}

/** GET /reports/categories?from=&to=&type= (#52): as categorias-mãe, da maior para a menor. */
export type CategoryReport = {
  type: CategoryReportType
  currency: string
  period: Period
  total: string
  items: (CategoryShare & { children: CategoryShare[] })[]
}
