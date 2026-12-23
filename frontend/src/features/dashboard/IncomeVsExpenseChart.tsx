import { Bar, BarChart, XAxis } from 'recharts'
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
import type { Cashflow } from './types'

const config = {
  income: { label: 'Receitas', color: 'var(--chart-1)' },
  expense: { label: 'Despesas', color: 'var(--chart-2)' },
} satisfies ChartConfig

const SERIES = ['income', 'expense'] as const

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

type Props = {
  cashflow?: Cashflow
  isError: boolean
  onRetry: () => void
  /** O fim do período (YYYY-MM-DD): o gráfico mostra os 6 meses que acabam nele. */
  end: string
  today: string
  locale: string
}

/** Barras de receitas e despesas de 6 meses, com uma tabela para leitores de ecrã. */
export function IncomeVsExpenseChart({ end, today, ...props }: Props) {
  const months = trailingMonths(6, end, today, props.locale)
  return (
    <Card className="min-w-0 gap-4 px-5 py-5 xl:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="font-heading text-lg font-semibold">Receitas vs. despesas</h2>
          <p className="text-xs text-muted-foreground">{capitalize(months)}</p>
        </div>
        <ul aria-hidden="true" className="flex gap-4 text-xs text-muted-foreground">
          {SERIES.map((key) => (
            <li key={key} className="flex items-center gap-1.5">
              <span
                className={`size-2.5 rounded-[3px] ${key === 'income' ? 'bg-chart-1' : 'bg-chart-2'}`}
              />
              {config[key].label}
            </li>
          ))}
        </ul>
      </div>
      <Body {...props} months={months} />
    </Card>
  )
}

type BodyProps = Omit<Props, 'end' | 'today'> & { months: string }

function Body({ cashflow, isError, onRetry, months, locale }: BodyProps) {
  if (!cashflow) {
    return isError ? (
      <div
        role="alert"
        className="flex h-[260px] flex-col items-center justify-center gap-3 text-sm"
      >
        <p>Não foi possível carregar o gráfico.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      </div>
    ) : (
      <Skeleton className="h-[260px] rounded-lg" />
    )
  }

  // A API dá strings; o Recharts precisa de números. Os textos continuam a usar as strings.
  const data = cashflow.items.map((item) => ({
    period: item.period,
    income: Number(item.income),
    expense: Number(item.expense),
  }))
  if (data.every((item) => item.income === 0 && item.expense === 0)) {
    return (
      <p className="flex h-[260px] items-center justify-center text-sm text-muted-foreground">
        Sem movimentos nos {months}
      </p>
    )
  }

  const fmt = (value: string | number) => money(value, locale, cashflow.currency)
  const month = (date: string) => monthLabel(date.slice(0, 7), locale)

  return (
    <>
      <ChartContainer config={config} className="aspect-auto h-[260px] w-full">
        <BarChart data={data} barGap={4} barCategoryGap="30%" accessibilityLayer>
          <XAxis
            dataKey="period"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            tickFormatter={(value: string) => capitalize(monthName(value, locale))}
          />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                labelFormatter={(value) => month(String(value))}
                formatter={(value, name, item) => (
                  <>
                    <span
                      className="size-2.5 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-muted-foreground">
                      {config[name as keyof typeof config]?.label ?? name}
                    </span>
                    <span className="ml-auto font-medium text-foreground tabular-nums">
                      {fmt(Number(value))}
                    </span>
                  </>
                )}
              />
            }
          />
          {SERIES.map((key) => (
            <Bar
              key={key}
              dataKey={key}
              fill={`var(--color-${key})`}
              radius={[4, 4, 0, 0]}
              maxBarSize={20}
            />
          ))}
        </BarChart>
      </ChartContainer>
      <table className="sr-only">
        <caption>Receitas e despesas nos {months}</caption>
        <thead>
          <tr>
            <th scope="col">Mês</th>
            <th scope="col">Receitas</th>
            <th scope="col">Despesas</th>
          </tr>
        </thead>
        <tbody>
          {cashflow.items.map((item) => (
            <tr key={item.period}>
              <th scope="row">{month(item.period)}</th>
              <td>{fmt(item.income)}</td>
              <td>{fmt(item.expense)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
