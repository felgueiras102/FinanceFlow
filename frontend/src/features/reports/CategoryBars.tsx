import { useId } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { money } from '@/lib/format'
import { cn } from '@/lib/utils'
import { percentText, topShares } from './format'
import type { CategoryReport } from './types'

/** Do verde mais forte para o mais claro, como no Figma; "Outras" fica neutra. */
const SHADES = [
  'bg-chart-1',
  'bg-chart-1/85',
  'bg-chart-1/70',
  'bg-chart-1/55',
  'bg-chart-1/40',
  'bg-chart-1/35',
]

type Props = {
  report?: CategoryReport
  isError: boolean
  onRetry: () => void
  /** "Trimestre", "Mês"…, para o subtítulo. */
  unitLabel: string
  /** "janeiro a março de 2026", para a legenda. */
  phrase: string
  locale: string
}

/** "Despesas por categoria": as 5 maiores e "Outras (N)", em barras horizontais. */
export function CategoryBars({ report, isError, onRetry, unitLabel, phrase, locale }: Props) {
  return (
    <Card className="min-w-0 gap-4 px-5 py-5">
      <div>
        <h2 className="font-heading text-lg font-semibold">Despesas por categoria</h2>
        {report && (
          <p className="text-xs text-muted-foreground">
            {unitLabel} · {money(report.total, locale, report.currency)}
          </p>
        )}
      </div>
      <Body
        report={report}
        isError={isError}
        onRetry={onRetry}
        unitLabel={unitLabel}
        phrase={phrase}
        locale={locale}
      />
    </Card>
  )
}

function Body({ report, isError, onRetry, phrase, locale }: Props) {
  // o nome do `figure` vem da legenda (nem todos os leitores de ecrã a usam sem isto)
  const captionId = useId()
  if (!report) {
    return isError ? (
      <div role="alert" className="space-y-3 text-sm">
        <p>Não foi possível carregar as categorias.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      </div>
    ) : (
      <div className="space-y-4">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-5" />
        ))}
      </div>
    )
  }
  if (report.items.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">Sem despesas neste período.</p>
    )
  }

  const rows = topShares(report)
  // a maior barra fica a 90 % do trilho, como no Figma
  const largest = Math.max(...rows.map((row) => row.percent))

  return (
    <figure aria-labelledby={captionId}>
      <ul className="space-y-3.5">
        {rows.map((row, i) => (
          <li
            key={row.key}
            className="grid grid-cols-[minmax(0,7.5rem)_minmax(3rem,1fr)_2.75rem_6.5rem] items-center gap-3 text-[0.8125rem]"
          >
            <span className="truncate font-medium">{row.name}</span>
            <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-sm bg-muted">
              <span
                className={cn(
                  'block h-full rounded-sm',
                  row.others ? 'bg-input' : SHADES[i % SHADES.length],
                )}
                style={{ width: `${largest > 0 ? (row.percent / largest) * 90 : 0}%` }}
              />
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {percentText(row.percent, locale, 0)}
            </span>
            <span className="text-right font-semibold tabular-nums">
              {money(row.total, locale, report.currency)}
            </span>
          </li>
        ))}
      </ul>
      <figcaption id={captionId} className="sr-only">
        Despesas por categoria em {phrase}: a parte de cada uma no total e o valor.
      </figcaption>
    </figure>
  )
}
