import { useState } from 'react'
import { dataFallback } from '@/components/data-fallback'
import { FloatingAddButton } from '@/components/FloatingAddButton'
import { ErrorState, RefreshError } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccounts, useTotalBalanceAsOf } from '@/features/accounts/api'
import { firstName } from '@/features/auth/initials'
import { useSession } from '@/features/auth/useSession'
import { useFormat } from '@/lib/useFormat'
import { useCategories } from '@/features/categories/api'
import { lastMonthsOf, periodPhrase } from '@/features/period/period'
import { PeriodSelector } from '@/features/period/PeriodSelector'
import { usePeriod } from '@/features/period/usePeriod'
import { TransactionFormDialog } from '@/features/transactions/TransactionFormDialog'
import { useMinWidth } from '@/hooks/use-min-width'
import { addDays, today as todayIn } from '@/lib/format'
import { useReturnFocus } from '@/lib/use-return-focus'
import { cn } from '@/lib/utils'
import { useCashflow, useDashboard, useSummary } from './api'
import { BudgetsCard } from './BudgetsCard'
import { IncomeVsExpenseChart } from './IncomeVsExpenseChart'
import { KpiCards } from './KpiCards'
import { NewUserState } from './NewUserState'
import { RecentTransactions } from './RecentTransactions'
import type { DashboardLayout } from './types'

const ADD = 'Adicionar transação'

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function DashboardSkeleton({ layout }: { layout: DashboardLayout }) {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">A carregar…</span>
      <div
        className={cn(
          'grid gap-4',
          layout === 'desktop' ? 'sm:grid-cols-2 xl:grid-cols-4' : 'grid-cols-3',
        )}
      >
        {Array.from({ length: layout === 'desktop' ? 4 : 3 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-xl xl:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  )
}

/** De `before` para `now`, em %. Sem base (zero), não há variação. */
function percentChange(now: number, before: number) {
  return before === 0 ? null : ((now - before) * 100) / Math.abs(before)
}

/** A página inicial: o resumo do período escolhido (Figma "Painel"). */
export function OverviewPage() {
  const { locale, timeZone } = useFormat()
  const today = todayIn(timeZone)
  const [period, setPeriod] = usePeriod()

  // Com as arquivadas: o saldo total do /dashboard também as soma, como o total das Contas.
  // O diálogo de transação só oferece as ativas.
  const accounts = useAccounts(true)
  // Com as arquivadas, como nas Transações: a mesma cache serve o diálogo das duas páginas.
  const categories = useCategories(true)
  const dashboard = useDashboard(period)
  const summary = useSummary(period)
  const cashflow = useCashflow(lastMonthsOf(6, period))
  const { data: me } = useSession()
  const greeting = firstName(me?.name)
  // o saldo total é o de hoje: só se compara com o fim do período anterior no período atual
  const isCurrent = period.from <= today && today <= period.to
  const balanceBefore = useTotalBalanceAsOf(isCurrent ? addDays(period.from, -1) : null)
  const [creating, setCreating] = useState(false)
  const isTablet = useMinWidth(768)
  const isDesktop = useMinWidth(1024)
  const layout: DashboardLayout = isDesktop ? 'desktop' : isTablet ? 'tablet' : 'mobile'
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()

  const isNewUser = accounts.data?.length === 0
  const search = new URLSearchParams(period).toString()

  function subtitle() {
    if (isNewUser) return 'Ainda não há nada para resumir.'
    const phrase = periodPhrase(period, locale)
    if (layout === 'mobile') return capitalize(phrase)
    return layout === 'tablet' ? `Resumo de ${phrase}` : `Este é o resumo de ${phrase}.`
  }

  function content() {
    if (isNewUser) return <NewUserState />
    if (!dashboard.data || !accounts.data) {
      const failed = (dashboard.isError && !dashboard.data) || (accounts.isError && !accounts.data)
      return failed ? (
        <ErrorState
          what="o painel"
          onRetry={() => {
            if (dashboard.isError) void dashboard.refetch()
            if (accounts.isError) void accounts.refetch()
          }}
        />
      ) : (
        <DashboardSkeleton layout={layout} />
      )
    }
    const chart = (
      <IncomeVsExpenseChart
        cashflow={cashflow.data}
        isError={cashflow.isError}
        onRetry={() => void cashflow.refetch()}
        end={period.to}
        today={today}
        locale={locale}
      />
    )
    const budgets = (
      <BudgetsCard
        month={period.to.slice(0, 7)}
        locale={locale}
        today={today}
        atRisk={layout !== 'desktop'}
      />
    )
    const recent = (
      <RecentTransactions
        transactions={dashboard.data.recentTransactions}
        locale={locale}
        today={today}
        allHref={`/transactions?${search}`}
      />
    )
    return (
      <div
        className={cn(
          'transition-opacity',
          layout === 'desktop' ? 'space-y-6' : 'space-y-3.5',
          (dashboard.isPlaceholderData || summary.isPlaceholderData) && 'opacity-60',
        )}
      >
        <KpiCards
          dashboard={dashboard.data}
          summary={summary.data}
          period={period}
          accountCount={accounts.data.length}
          balanceChange={
            balanceBefore.data === undefined || balanceBefore.data === null
              ? null
              : percentChange(Number(dashboard.data.totalBalance), balanceBefore.data)
          }
          layout={layout}
          locale={locale}
        />
        {layout === 'mobile' ? (
          // o que pede atenção vem primeiro; o gráfico, que é para analisar, fica no fim
          <>
            {budgets}
            {recent}
            {chart}
          </>
        ) : (
          <>
            <div className="grid gap-4 xl:grid-cols-3">
              {chart}
              {budgets}
            </div>
            {recent}
          </>
        )}
      </div>
    )
  }

  return (
    // em telemóvel, o espaço em baixo deixa o botão flutuante fora do conteúdo
    <section className={cn('space-y-6', layout === 'mobile' && 'space-y-4 pb-20')}>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold lg:text-3xl">
            {greeting ? `Olá, ${greeting}` : 'Painel'}
          </h1>
          <p className="text-sm text-muted-foreground">{subtitle()}</p>
        </div>
        {!isNewUser && (
          <div className="flex flex-wrap items-center gap-2">
            <PeriodSelector
              value={period}
              onChange={setPeriod}
              locale={locale}
              today={today}
              compact={layout !== 'desktop'}
            />
            {layout === 'mobile' ? (
              <FloatingAddButton ref={opener} label={ADD} onClick={() => setCreating(true)} />
            ) : (
              <Button ref={opener} onClick={() => setCreating(true)}>
                {ADD}
              </Button>
            )}
          </div>
        )}
      </header>
      {!isNewUser && dashboard.data && dashboard.isError && !dashboard.isFetching && (
        <RefreshError onRetry={() => void dashboard.refetch()} />
      )}
      {content()}
      <TransactionFormDialog
        accounts={accounts.data ?? []}
        categories={categories.data ?? []}
        fallback={dataFallback('as contas e as categorias', accounts, categories)}
        open={creating}
        onOpenChange={setCreating}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </section>
  )
}
