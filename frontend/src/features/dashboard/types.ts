import type { Budget } from '@/features/budgets/types'
import type { Period } from '@/features/period/period'
import type { TransactionType } from '@/features/transactions/types'

/** Os montantes chegam como strings ("1234.50"): só os gráficos os convertem para número. */
export type RecentTransaction = {
  id: string
  date: string // YYYY-MM-DD
  description: string
  type: TransactionType
  amount: string // sempre positivo: a direção vem do tipo
  currency: string
  status: 'CONFIRMED' | 'REVERSED'
  accountId: string
  accountName: string
  categoryId: string | null
  categoryName: string | null
}

export type DashboardGoal = {
  id: string
  name: string
  targetAmount: string
  currency: string
  targetDate: string | null
  status: 'ACTIVE' | 'ACHIEVED' | 'CANCELLED'
  contributed: string
  remaining: string
  progressPercent: number
}

/** GET /dashboard?from=&to= (#49). */
export type Dashboard = {
  period: Period
  currency: string
  /** Saldo de todas as contas, arquivadas incluídas, hoje (não depende do período). */
  totalBalance: string
  income: string
  expense: string
  net: string
  /** Com `categoryId` e `name` a null, as despesas sem categoria. */
  topCategories: { categoryId: string | null; name: string | null; total: string }[]
  /** Sempre do mês atual, com percent ≥ 80. */
  budgetsAtRisk: Budget[]
  /** As últimas 10, de qualquer tipo e estado; não dependem do período. */
  recentTransactions: RecentTransaction[]
  goals: DashboardGoal[]
}

type Totals = { income: string; expense: string; net: string }

/** GET /reports/summary?from=&to= (#52). */
export type ReportSummary = {
  period: Period
  previousPeriod: Period
  currency: string
  current: Totals
  previous: Totals
  /** Variação em % com 1 casa ("20.0"); null quando o valor anterior é zero. */
  change: { income: string | null; expense: string | null; net: string | null }
}

/** GET /reports/cashflow?from=&to=&granularity=month (#52): um item por mês, a zero se vazio. */
export type Cashflow = {
  granularity: 'month' | 'week'
  currency: string
  period: Period
  items: ({ period: string } & Totals)[]
}

/** O painel muda de conteúdo, e não só de colunas: telemóvel, tablet (768 a 1023 px) e computador. */
export type DashboardLayout = 'mobile' | 'tablet' | 'desktop'
