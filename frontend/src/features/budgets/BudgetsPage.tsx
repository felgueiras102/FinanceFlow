import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ArrowDownRight, Target, Wallet } from 'lucide-react'
import { dataFallback } from '@/components/data-fallback'
import { Indicator } from '@/components/Indicator'
import { EmptyState, ErrorState, RefreshError } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Notice } from '@/features/auth/Notice'
import { useFormat } from '@/lib/useFormat'
import { useCategories } from '@/features/categories/api'
import { money, monthName, today as todayIn } from '@/lib/format'
import { useReturnFocus } from '@/lib/use-return-focus'
import { useBudgets } from './api'
import { BudgetFormDialog } from './BudgetFormDialog'
import { BudgetRow } from './BudgetRow'
import { isMonth, monthProgress } from './month'
import { MonthPicker } from './MonthPicker'
import { budgetTotals, byPercentDesc, warningTitle } from './summary'
import type { Budget } from './types'

const NEW = 'Novo orçamento'

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Novo orçamento, ou a edição de `budget`. Ao fechar, o orçamento fica, para o título não mudar. */
type DialogState = { open: boolean; budget?: Budget }

export function BudgetsPage() {
  const [params, setParams] = useSearchParams()
  const { locale, currency, timeZone } = useFormat()
  const today = todayIn(timeZone)
  // O mês vive no endereço: recarregar ou partilhar o link mantém-no.
  const requested = params.get('month')
  const month = isMonth(requested) ? requested : today.slice(0, 7)

  const { data, isError, isFetching, refetch } = useBudgets(month)
  // Com as arquivadas: um orçamento antigo pode ser de uma categoria arquivada (para o parentId).
  const categories = useCategories(true)
  const categoriesFallback = dataFallback('as categorias', categories)
  const [dialog, setDialog] = useState<DialogState>({ open: false })
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()

  const open = (budget?: Budget) => (event: { currentTarget: HTMLButtonElement }) => {
    opener.current = event.currentTarget
    setDialog({ open: true, budget })
  }

  function content() {
    if (!data) {
      return isError && !isFetching ? (
        <ErrorState what="os orçamentos" onRetry={() => void refetch()} />
      ) : (
        <div role="status" className="space-y-6">
          <span className="sr-only">A carregar…</span>
          <div className="grid gap-4 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-48 rounded-xl" />
        </div>
      )
    }
    if (data.length === 0) {
      return (
        <Card className="px-4">
          <EmptyState
            icon={Target}
            title={`${capitalize(monthName(`${month}-01`, locale, 'long'))} ainda não tem orçamentos`}
            description="Define quanto queres gastar em cada categoria. Avisamos-te quando chegares aos 80 %."
            action={<Button onClick={open()}>Criar o primeiro</Button>}
          />
        </Card>
      )
    }

    const totals = budgetTotals(data, categories.data ?? [])
    const warning = warningTitle(data)
    const fmt = (value: number) => money(value, locale, data[0].currency)
    return (
      <>
        {/* sem as categorias, uma subcategoria contava duas vezes nos totais */}
        {categoriesFallback ?? (
          <dl className="grid gap-4 sm:grid-cols-3">
            <Indicator
              icon={Target}
              label="Orçamentado"
              value={fmt(totals.limit)}
              caption={data.length === 1 ? '1 categoria' : `${data.length} categorias`}
            />
            <Indicator
              icon={ArrowDownRight}
              label="Gasto até hoje"
              value={fmt(totals.spent)}
              caption={`${totals.percent} % do total`}
            />
            <Indicator
              icon={Wallet}
              label="Disponível"
              value={fmt(totals.available)}
              valueClassName={totals.available < 0 ? 'text-erro-texto' : undefined}
              caption={monthProgress(month, today)}
            />
          </dl>
        )}
        {warning && (
          <Notice tone="warning" title={warning}>
            A barra muda de cor quando uma categoria chega aos 80 % e quando passa os 100 %.
          </Notice>
        )}
        <Card className="gap-4 px-5 py-5">
          <div>
            <h2 className="font-heading text-lg font-semibold">Por categoria</h2>
            <p className="text-xs text-muted-foreground">Ordenado por % usado</p>
          </div>
          {/* em colunas e não em linhas: os mais usados ficam todos à esquerda, de cima para baixo */}
          <ul className="gap-x-10 md:columns-2">
            {byPercentDesc(data).map((budget) => (
              <li key={budget.id} className="mb-4 break-inside-avoid last:mb-0">
                <BudgetRow budget={budget} locale={locale} onEdit={open(budget)} />
              </li>
            ))}
          </ul>
        </Card>
      </>
    )
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Orçamentos</h1>
          <p className="text-sm text-muted-foreground">Limites mensais por categoria</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-md:w-full">
          <MonthPicker
            value={month}
            onChange={(next) => setParams({ month: next })}
            locale={locale}
          />
          {data && (
            <Button className="max-md:w-full" onClick={open()}>
              {NEW}
            </Button>
          )}
        </div>
      </header>
      {data && isError && !isFetching && <RefreshError onRetry={() => void refetch()} />}
      {content()}
      <BudgetFormDialog
        budget={dialog.budget}
        month={month}
        budgets={data ?? []}
        categories={categories.data ?? []}
        fallback={categoriesFallback}
        locale={locale}
        currency={currency}
        open={dialog.open}
        onOpenChange={(isOpen) => !isOpen && setDialog((d) => ({ ...d, open: false }))}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </section>
  )
}
