import { ArrowDownRight, ArrowUpRight, Target, Wallet } from 'lucide-react'
import { Indicator } from '@/components/Indicator'
import { previousPeriodName, unitNoun, unitOf, type Period } from '@/features/period/period'
import { decimal, money } from '@/lib/format'
import { cn } from '@/lib/utils'
import { savingsRate, savingsRateChange } from './kpis'
import type { Dashboard, ReportSummary } from './types'

type Props = {
  dashboard: Dashboard
  /** Sem ele (a carregar ou com erro), os indicadores ficam sem variação. */
  summary?: ReportSummary
  period: Period
  accountCount: number
  /** Variação do saldo total face ao fim do período anterior, em %. Só no período atual. */
  balanceChange?: number | null
  locale: string
}

/** Os quatro indicadores do topo do painel, num `<dl>`. */
export function KpiCards({
  dashboard,
  summary,
  period,
  accountCount,
  balanceChange,
  locale,
}: Props) {
  const fmt = (value: string) => money(value, locale, dashboard.currency)
  const noun = unitNoun(unitOf(period))
  const previous = previousPeriodName(period, locale)
  const change = summary?.change
  const rate = savingsRate(dashboard.income, dashboard.net)

  return (
    <dl className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
      <Indicator
        icon={Wallet}
        label="Saldo total"
        value={fmt(dashboard.totalBalance)}
        caption={accountCount === 1 ? 'em 1 conta' : `em ${accountCount} contas`}
        {...variation(balanceChange, { goodWhenUp: true, previous, locale })}
      />
      <Indicator
        icon={ArrowUpRight}
        label={`Receitas do ${noun}`}
        value={fmt(dashboard.income)}
        {...variation(change?.income, { goodWhenUp: true, previous, locale })}
      />
      <Indicator
        icon={ArrowDownRight}
        label={`Despesas do ${noun}`}
        value={fmt(dashboard.expense)}
        {...variation(change?.expense, { goodWhenUp: false, previous, locale })}
      />
      <Indicator
        icon={Target}
        label="Taxa de poupança"
        // sem receitas não há taxa: não se divide por zero
        value={rate === null ? '—' : `${decimal(rate, locale)} %`}
        {...variation(summary && savingsRateChange(summary), {
          goodWhenUp: true,
          previous,
          locale,
          points: true,
        })}
      />
    </dl>
  )
}

type VariationOptions = {
  /** Nas despesas, subir é mau. */
  goodWhenUp: boolean
  /** "fevereiro", "4.º trimestre", "2025"… */
  previous: string
  locale: string
  /** Pontos percentuais (para a taxa de poupança) em vez de %. */
  points?: boolean
}

/**
 * A linha "↗ + 9,8 % vs. fevereiro", com a cor de bom ou mau. O sinal fica sempre no texto,
 * para não depender da cor nem da seta. Sem valor anterior (`null`), não há linha.
 */
function variation(
  value: string | number | null | undefined,
  { goodWhenUp, previous, locale, points = false }: VariationOptions,
) {
  if (value === null || value === undefined) return {}
  const rounded = Math.round(Number(value) * 10) / 10
  if (rounded === 0) return { caption: `igual a ${previous}` }

  const up = rounded > 0
  const Arrow = up ? ArrowUpRight : ArrowDownRight
  return {
    caption: (
      <>
        <Arrow aria-hidden="true" className="size-3.5 shrink-0" />
        {`${up ? '+' : '−'} ${decimal(Math.abs(rounded), locale)} ${points ? 'p.p.' : '%'} vs. ${previous}`}
      </>
    ),
    captionClassName: cn(
      'flex items-center gap-1',
      up === goodWhenUp ? 'text-texto-destaque' : 'text-erro-texto',
    ),
  }
}
