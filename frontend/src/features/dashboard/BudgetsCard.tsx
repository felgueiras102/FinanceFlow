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
const SHOWN_AT_RISK = 3

type Props = {
  /** YYYY-MM: o mês em que o período termina. */
  month: string
  locale: string
  /** YYYY-MM-DD: o ano só aparece no título quando não é o atual. */
  today: string
  /** Em telemóvel e tablet: só os que chegaram aos 80 % (Figma "Orçamentos em risco"). */
  atRisk?: boolean
}

/** Os 4 orçamentos mais usados do mês, com as barras dos Orçamentos. */
export function BudgetsCard({ month, locale, today, atRisk = false }: Props) {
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
    const sorted = byPercentDesc(data)
    const shown = atRisk
      ? sorted
          .filter((b) => budgetStatus(b.percent, b.remaining).level !== 'ok')
          .slice(0, SHOWN_AT_RISK)
      : sorted.slice(0, SHOWN)
    return (
      <>
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum orçamento chegou aos 80 %.</p>
        ) : (
          <ul className="space-y-4">
            {shown.map((budget) => (
              <li key={budget.id}>
                <BudgetRow budget={budget} locale={locale} />
              </li>
            ))}
          </ul>
        )}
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
        <h2 className="font-heading text-lg font-semibold">
          {atRisk ? 'Orçamentos em risco' : `Orçamentos de ${name}`}
        </h2>
        {!atRisk && !!data?.length && (
          <p className="text-xs text-muted-foreground">
            {within} de {data.length} dentro do limite
          </p>
        )}
      </div>
      {content()}
    </Card>
  )
}
