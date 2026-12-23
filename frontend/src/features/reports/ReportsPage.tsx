import { useState } from 'react'
import { ErrorState, RefreshError } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormat } from '@/lib/useFormat'
import { useTotalBalancesAsOf } from '@/features/accounts/api'
import { useCashflow, useSummary } from '@/features/dashboard/api'
import { lastMonthsOf, unitNoun, unitOf } from '@/features/period/period'
import { PeriodSelector } from '@/features/period/PeriodSelector'
import { usePeriod } from '@/features/period/usePeriod'
import { today as todayIn } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useCategoryReport } from './api'
import { CategoryBars } from './CategoryBars'
import { CategoryDetail } from './CategoryDetail'
import { capitalize, monthEnds, rangePhrase } from './format'
import { MonthEndBalanceChart } from './MonthEndBalanceChart'
import { MonthlyTable } from './MonthlyTable'
import { ReportKpis } from './ReportKpis'
import type { CategoryReportType } from './types'

function ReportsSkeleton() {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">A carregar…</span>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
      <Skeleton className="h-40 rounded-xl" />
    </div>
  )
}

/**
 * Relatórios (Figma "Relatórios"): os totais do período comparados com o anterior, as despesas
 * por categoria, o saldo de cada mês e as tabelas por mês e por categoria.
 *
 * O período vem do endereço (`usePeriod`), partilhado com o Painel e as Transações. Um `from`
 * depois do `to` escrito à mão não chega aqui: o `usePeriod` troca as duas datas.
 */
export function ReportsPage() {
  const { locale, timeZone } = useFormat()
  const today = todayIn(timeZone)
  const [period, setPeriod] = usePeriod()
  const [type, setType] = useState<CategoryReportType>('EXPENSE')

  const summary = useSummary(period)
  // a tabela usa os meses do período; o gráfico, os 12 meses que acabam no fim dele
  const months = useCashflow(period)
  // o gráfico: o saldo no fim de cada um dos 12 meses que acabam no fim do período (até hoje)
  const ends = monthEnds(lastMonthsOf(12, period), today)
  const balances = useTotalBalancesAsOf(ends)
  const expenses = useCategoryReport(period, 'EXPENSE')
  // com "Despesas", é o mesmo pedido (e a mesma cache) que o de cima
  const detail = useCategoryReport(period, type)

  const phrase = rangePhrase(period, locale)
  const noun = unitNoun(unitOf(period))
  const unitLabel = capitalize(noun)

  function content() {
    if (!summary.data) {
      return summary.isError ? (
        <ErrorState what="o relatório" onRetry={() => void summary.refetch()} />
      ) : (
        <ReportsSkeleton />
      )
    }
    const loading = [summary, months, expenses, detail].some((q) => q.isPlaceholderData)
    return (
      <div className={cn('space-y-6 transition-opacity', loading && 'opacity-60')}>
        <ReportKpis
          summary={summary.data}
          expenses={expenses.data}
          period={period}
          locale={locale}
        />
        {/* cada cartão com a sua altura, como no Figma */}
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <CategoryBars
            report={expenses.data}
            isError={expenses.isError}
            onRetry={() => void expenses.refetch()}
            unitLabel={unitLabel}
            phrase={phrase}
            locale={locale}
          />
          <MonthEndBalanceChart
            balances={balances.data}
            currency={summary.data.currency}
            isError={balances.isError}
            onRetry={balances.refetch}
            // num período todo no futuro não há nenhum
            count={ends.length || 12}
            end={ends.at(-1) ?? period.to}
            today={today}
            locale={locale}
          />
        </div>
        <MonthlyTable
          cashflow={months.data}
          isError={months.isError}
          onRetry={() => void months.refetch()}
          phrase={phrase}
          locale={locale}
        />
        <CategoryDetail
          type={type}
          onTypeChange={setType}
          report={detail.data}
          isError={detail.isError}
          onRetry={() => void detail.refetch()}
          phrase={phrase}
          locale={locale}
        />
      </div>
    )
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Relatórios</h1>
          <p className="text-sm text-muted-foreground">{capitalize(phrase)}</p>
        </div>
        <PeriodSelector value={period} onChange={setPeriod} locale={locale} today={today} />
      </header>
      {summary.data && summary.isError && !summary.isFetching && (
        <RefreshError onRetry={() => void summary.refetch()} />
      )}
      {content()}
    </section>
  )
}
