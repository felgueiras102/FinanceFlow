import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { ArrowDownRight, Target, Wallet, type LucideIcon } from 'lucide-react'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Notice } from '@/features/auth/Notice'
import { useSession } from '@/features/auth/useSession'
import { useCategories } from '@/features/categories/api'
import { money, today as todayIn } from '@/lib/format'
import { useReturnFocus } from '@/lib/use-return-focus'
import { cn } from '@/lib/utils'
import { useBudgets } from './api'
import { BudgetFormDialog } from './BudgetFormDialog'
import { BudgetRow } from './BudgetRow'
import { isMonth, monthProgress } from './month'
import { MonthPicker } from './MonthPicker'
import { budgetTotals, byPercentDesc, warningTitle } from './summary'
import type { Budget } from './types'

const NEW = 'Novo orçamento'

/** Novo orçamento, ou a edição de `budget`. Ao fechar, o orçamento fica, para o título não mudar. */
type DialogState = { open: boolean; budget?: Budget }

export function BudgetsPage() {
  const [params, setParams] = useSearchParams()
  const { data: me } = useSession()
  const locale = me?.locale ?? 'pt-PT'
  const currency = me?.baseCurrency ?? 'EUR'
  const today = todayIn(me?.timezone)
  // O mês vive no endereço: recarregar ou partilhar o link mantém-no.
  const requested = params.get('month')
  const month = isMonth(requested) ? requested : today.slice(0, 7)

  const { data, isError, isFetching, refetch } = useBudgets(month)
  // Com as arquivadas: um orçamento antigo pode ser de uma categoria arquivada (para o parentId).
  const categories = useCategories(true)
  const [dialog, setDialog] = useState<DialogState>({ open: false })
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()

  const open = (budget?: Budget) => (event: { currentTarget: HTMLButtonElement }) => {
    opener.current = event.currentTarget
    setDialog({ open: true, budget })
  }
  const newButton = <Button onClick={open()}>{NEW}</Button>

  function content() {
    if (!data) {
      return isError && !isFetching ? (
        <ErrorState onRetry={() => void refetch()} />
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
        <div className="rounded-xl bg-card px-4 ring-1 ring-foreground/10">
          <EmptyState title="Ainda não tens orçamentos para este mês" action={newButton} />
        </div>
      )
    }

    const totals = budgetTotals(data, categories.data ?? [])
    const warning = warningTitle(data)
    const fmt = (value: number) => money(value, locale, data[0].currency)
    return (
      <>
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
          <ul className="grid gap-x-10 gap-y-4 md:grid-cols-2">
            {byPercentDesc(data).map((budget) => (
              <li key={budget.id}>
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
        <div className="flex items-center gap-2">
          <MonthPicker
            value={month}
            onChange={(next) => setParams({ month: next })}
            locale={locale}
          />
          {/* Sem orçamentos, o botão está no estado vazio. */}
          {!!data?.length && newButton}
        </div>
      </header>
      {content()}
      <BudgetFormDialog
        budget={dialog.budget}
        month={month}
        budgets={data ?? []}
        categories={categories.data ?? []}
        locale={locale}
        currency={currency}
        open={dialog.open}
        onOpenChange={(isOpen) => !isOpen && setDialog((d) => ({ ...d, open: false }))}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </section>
  )
}

type IndicatorProps = {
  icon: LucideIcon
  label: string
  value: string
  caption: ReactNode
  valueClassName?: string
}

function Indicator({ icon: Icon, label, value, caption, valueClassName }: IndicatorProps) {
  return (
    <Card className="gap-0 px-5 py-4">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon aria-hidden="true" className="size-3.5" />
        {label}
      </dt>
      <dd className={cn('mt-2 font-heading text-3xl font-semibold tabular-nums', valueClassName)}>
        {value}
      </dd>
      <dd className="mt-1 text-xs text-muted-foreground">{caption}</dd>
    </Card>
  )
}
