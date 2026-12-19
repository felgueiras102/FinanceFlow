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
import type { Cashflow } from '@/features/dashboard/types'
import { money, monthName } from '@/lib/format'

const config = {
  net: { label: 'Saldo do mês', color: 'var(--chart-1)' },
} satisfies ChartConfig

type Props = {
  cashflow?: Cashflow
  isError: boolean
  onRetry: () => void
  locale: string
}

/**
 * "Saldo do mês" (receitas menos despesas) dos últimos 12 meses, com o mais recente destacado.
 * O Figma chama-lhe "Saldo no fim de cada mês", mas a API não guarda saldos antigos.
 */
export function MonthlyNetChart({ cashflow, isError, onRetry, locale }: Props) {
  return (
    <Card className="min-w-0 gap-4 px-5 py-5">
      <div>
        <h2 className="font-heading text-lg font-semibold">Saldo do mês</h2>
        <p className="text-xs text-muted-foreground">Últimos 12 meses</p>
      </div>
      <Body cashflow={cashflow} isError={isError} onRetry={onRetry} locale={locale} />
    </Card>
  )
}

function Body({ cashflow, isError, onRetry, locale }: Props) {
  // o nome do `figure` vem da legenda (nem todos os leitores de ecrã a usam sem isto)
  const captionId = useId()
  if (!cashflow) {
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

  // A API dá strings; o Recharts precisa de números. Os textos continuam a usar as strings.
  const data = cashflow.items.map((item) => ({ period: item.period, net: Number(item.net) }))
  if (data.every((item) => item.net === 0)) {
    return (
      <p className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
        Sem movimentos nos últimos 12 meses
      </p>
    )
  }

  const fmt = (value: string | number) => money(value, locale, cashflow.currency)
  const month = (date: string) => monthLabel(date.slice(0, 7), locale)
  const latest = data.length - 1
  const hasNegative = data.some((item) => item.net < 0)

  return (
    <figure aria-labelledby={captionId}>
      <ChartContainer config={config} className="aspect-auto h-[220px] w-full">
        <BarChart data={data} barCategoryGap="20%" accessibilityLayer>
          <XAxis
            dataKey="period"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tick={{ fontSize: 11 }}
            tickFormatter={(value: string) => monthName(value, locale)}
          />
          {/* as colunas partem sempre do zero, também com meses negativos */}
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
                    <span className="text-muted-foreground">{config.net.label}</span>
                    <span className="ml-auto font-medium text-foreground tabular-nums">
                      {fmt(Number(value))}
                    </span>
                  </>
                )}
              />
            }
          />
          <Bar
            dataKey="net"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
            // o mês mais recente a cheio; os negativos na cor das despesas
            shape={(props) => (
              <Rectangle
                {...props}
                fill={data[props.index]?.net < 0 ? 'var(--chart-2)' : 'var(--color-net)'}
                fillOpacity={props.index === latest ? 1 : 0.35}
              />
            )}
          />
        </BarChart>
      </ChartContainer>
      <figcaption id={captionId} className="sr-only">
        Saldo de cada um dos últimos 12 meses: receitas menos despesas. O mês mais recente está
        destacado.
      </figcaption>
      <table className="sr-only">
        <caption>Saldo do mês nos últimos 12 meses</caption>
        <thead>
          <tr>
            <th scope="col">Mês</th>
            <th scope="col">Saldo do mês</th>
          </tr>
        </thead>
        <tbody>
          {cashflow.items.map((item) => (
            <tr key={item.period}>
              <th scope="row">{month(item.period)}</th>
              <td>{fmt(item.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
