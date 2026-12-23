import { useId } from 'react'
import { Bar, BarChart, Rectangle, ReferenceLine, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { monthLabel } from '@/features/budgets/month'
import { trailingMonths } from '@/features/period/period'
import { money, monthName } from '@/lib/format'
import { capitalize } from './format'

const config = {
  balance: { label: 'Saldo no fim do mês', color: 'var(--chart-1)' },
} satisfies ChartConfig

/** `date`: o último dia do mês (ou hoje, no mês corrente). */
export type MonthEndBalance = { date: string; balance: number | null }

type Props = {
  balances?: MonthEndBalance[]
  currency: string
  isError: boolean
  onRetry: () => void
  /** Quantos meses, e um dia do último (YYYY-MM-DD). */
  count: number
  end: string
  today: string
  locale: string
}

/**
 * "Saldo no fim de cada mês" (Figma "Relatórios"): o saldo de todas as contas no último dia de
 * cada um dos 12 meses que acabam no fim do período, calculado pela API a partir das transações
 * (`?asOf=`). Os meses que ainda não começaram ficam de fora.
 */
export function MonthEndBalanceChart({ count, end, today, ...props }: Props) {
  const months = trailingMonths(count, end, today, props.locale)
  return (
    <Card className="min-w-0 gap-4 px-5 py-5">
      <div>
        <h2 className="font-heading text-lg font-semibold">Saldo no fim de cada mês</h2>
        <p className="text-xs text-muted-foreground">{capitalize(months)}</p>
      </div>
      <Body {...props} months={months} single={count === 1} />
    </Card>
  )
}

type BodyProps = Omit<Props, 'count' | 'end' | 'today'> & { months: string; single: boolean }

function Body({ balances, currency, isError, onRetry, months, single, locale }: BodyProps) {
  // o nome do `figure` vem da legenda (nem todos os leitores de ecrã a usam sem isto)
  const captionId = useId()
  if (!balances) {
    return isError ? (
      <div
        role="alert"
        className="flex h-[220px] flex-col items-center justify-center gap-3 text-sm"
      >
        <p>Não foi possível carregar o gráfico.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      </div>
    ) : (
      <Skeleton className="h-[220px] rounded-lg" />
    )
  }

  const data = balances.map((item) => ({ date: item.date, balance: item.balance ?? 0 }))
  if (data.every((item) => item.balance === 0)) {
    return (
      <p className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
        Sem saldo {single ? 'em' : 'nos'} {months}
      </p>
    )
  }
  const fmt = (value: number) => money(value, locale, currency)
  const month = (date: string) => monthLabel(date.slice(0, 7), locale)
  const each = single ? months : `cada um dos ${months}`
  const latest = data.length - 1
  const hasNegative = data.some((item) => item.balance < 0)

  return (
    <figure aria-labelledby={captionId}>
      <ChartContainer config={config} className="aspect-auto h-[220px] w-full">
        <BarChart data={data} barCategoryGap="20%" accessibilityLayer>
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            tickFormatter={(value: string) => monthName(value, locale)}
          />
          {/* as colunas partem sempre do zero, também com saldos negativos */}
          <YAxis
            hide
            domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]}
          />
          {hasNegative && <ReferenceLine y={0} stroke="var(--border)" />}
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                labelFormatter={(value) => month(String(value))}
                formatter={(value) => (
                  <>
                    <span className="text-muted-foreground">{config.balance.label}</span>
                    <span className="ml-auto font-medium text-foreground tabular-nums">
                      {fmt(Number(value))}
                    </span>
                  </>
                )}
              />
            }
          />
          <Bar
            dataKey="balance"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
            // o mês mais recente a cheio; os negativos na cor das despesas
            shape={(props) => (
              <Rectangle
                {...props}
                fill={data[props.index]?.balance < 0 ? 'var(--chart-2)' : 'var(--color-balance)'}
                fillOpacity={props.index === latest ? 1 : 0.35}
              />
            )}
          />
        </BarChart>
      </ChartContainer>
      <figcaption id={captionId} className="sr-only">
        Saldo de todas as contas no fim de {each}. O mês mais recente está destacado.
      </figcaption>
      <table className="sr-only">
        <caption>Saldo no fim de {each}</caption>
        <thead>
          <tr>
            <th scope="col">Mês</th>
            <th scope="col">Saldo no fim do mês</th>
          </tr>
        </thead>
        <tbody>
          {data.map((item) => (
            <tr key={item.date}>
              <th scope="row">{month(item.date)}</th>
              <td>{fmt(item.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
