import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useBudgets } from '@/features/budgets/api'
import { BudgetRow } from '@/features/budgets/BudgetRow'
import { budgetStatus } from '@/features/budgets/budgetStatus'
import { byPercentDesc } from '@/features/budgets/summary'
import { monthName } from '@/lib/format'

const SHOWN = 4

type Props = {
  /** YYYY-MM: o mês em que o período termina. */
  month: string
  locale: string
  /** YYYY-MM-DD: o ano só aparece no título quando não é o atual. */
  today: string
}

/** Os 4 orçamentos mais usados do mês, com as barras dos Orçamentos. */
export function BudgetsCard({ month, locale, today }: Props) {
  const { data, isError, refetch } = useBudgets(month)
  const year = month.slice(0, 4)
  const name = `${monthName(`${month}-01`, locale, 'long')}${year === today.slice(0, 4) ? '' : ` de ${year}`}`
  const link = `/budgets?month=${month}`

  function content() {
    if (!data) {
      return isError ? (
        <div role="alert" className="space-y-3 text-sm">
          <p>Não foi possível carregar os orçamentos.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      )
    }
    if (data.length === 0) {
      return (
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">Ainda não tens orçamentos para este mês.</p>
          <Button variant="outline" size="sm" asChild>
            <Link to={link}>Criar orçamento</Link>
          </Button>
        </div>
      )
    }
    return (
      <>
        <ul className="space-y-4">
          {byPercentDesc(data)
            .slice(0, SHOWN)
            .map((budget) => (
              <li key={budget.id}>
                <BudgetRow budget={budget} locale={locale} />
              </li>
            ))}
        </ul>
        <Link
          to={link}
          className="mt-auto self-start text-sm font-medium text-texto-destaque hover:underline"
        >
          Ver todos os orçamentos
        </Link>
      </>
    )
  }

  const within = data?.filter((b) => budgetStatus(b.percent, b.remaining).level !== 'over').length
  return (
    <Card className="min-w-0 gap-4 px-5 py-5">
      <div>
        <h2 className="font-heading text-lg font-semibold">Orçamentos de {name}</h2>
        {!!data?.length && (
          <p className="text-xs text-muted-foreground">
            {within} de {data.length} dentro do limite
          </p>
        )}
      </div>
      {content()}
    </Card>
  )
}
