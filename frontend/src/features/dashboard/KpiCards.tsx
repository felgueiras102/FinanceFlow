import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Target, Wallet } from 'lucide-react'
import { Indicator } from '@/components/Indicator'
import { previousPeriodName, unitNoun, unitOf, type Period } from '@/features/period/period'
import { decimal, money } from '@/lib/format'
import { cn } from '@/lib/utils'
import { savingsRate, savingsRateChange } from './kpis'
import type { Dashboard, DashboardLayout, ReportSummary } from './types'

type Props = {
  dashboard: Dashboard
  /** Sem ele (a carregar ou com erro), os indicadores ficam sem variação. */
  summary?: ReportSummary
  period: Period
  accountCount: number
  /** Variação do saldo total face ao fim do período anterior, em %. Só no período atual. */
  balanceChange?: number | null
  layout: DashboardLayout
  locale: string
}

/**
 * Os indicadores do topo do painel, num `<dl>`: quatro no computador, três no tablet e, em
 * telemóvel, o saldo num cartão escuro com as receitas e as despesas por baixo.
 */
export function KpiCards({
  dashboard,
  summary,
  period,
  accountCount,
  balanceChange,
  layout,
  locale,
}: Props) {
  const fmt = (value: string) => money(value, locale, dashboard.currency)
  const noun = unitNoun(unitOf(period))
  const previous = previousPeriodName(period, locale)
  const change = summary?.change
  const rate = savingsRate(dashboard.income, dashboard.net)
  const accountsText = accountCount === 1 ? 'em 1 conta' : `em ${accountCount} contas`

  if (layout !== 'desktop') {
    const mobile = layout === 'mobile'
    const balance = fmt(dashboard.totalBalance)
    const { caption, up } = variation(balanceChange, {
      goodWhenUp: true,
      previous,
      locale,
      versus: 'face a',
    })
    return (
      <dl className={cn('grid gap-3', mobile ? 'grid-cols-2' : 'grid-cols-3')}>
        {mobile ? (
          <div className="col-span-2 rounded-2xl bg-fundo-inverso p-4.5 text-white">
            <dt className="text-[0.8125rem] font-medium text-sidebar-foreground">Saldo total</dt>
            <dd className="mt-1 font-heading text-3xl font-semibold wrap-anywhere tabular-nums">
              {balance}
            </dd>
            <dd
              className={cn(
                'mt-2 flex items-center gap-1 text-xs font-medium',
                up === false ? 'text-[#ff9d8e]' : 'text-acento-claro',
              )}
            >
              {caption ?? accountsText}
            </dd>
          </div>
        ) : (
          <Indicator compact label="Saldo total" value={balance} />
        )}
        <Indicator compact label="Receitas" value={fmt(dashboard.income)} />
        <Indicator compact label="Despesas" value={fmt(dashboard.expense)} />
      </dl>
    )
  }

  const props = (
    value: string | number | null | undefined,
    goodWhenUp: boolean,
    points = false,
  ) => {
    const { caption, captionClassName } = variation(value, { goodWhenUp, previous, locale, points })
    return caption === undefined ? {} : { caption, captionClassName }
  }
  return (
    // quatro lado a lado só com largura para os valores; antes disso, dois por linha
    <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Indicator
        icon={Wallet}
        label="Saldo total"
        value={fmt(dashboard.totalBalance)}
        caption={accountsText}
        {...props(balanceChange, true)}
      />
      <Indicator
        icon={ArrowUpRight}
        label={`Receitas do ${noun}`}
        value={fmt(dashboard.income)}
        {...props(change?.income, true)}
      />
      <Indicator
        icon={ArrowDownRight}
        label={`Despesas do ${noun}`}
        value={fmt(dashboard.expense)}
        {...props(change?.expense, false)}
      />
      <Indicator
        icon={Target}
        label="Taxa de poupança"
        // sem receitas não há taxa: não se divide por zero
        value={rate === null ? '—' : `${decimal(rate, locale)} %`}
        {...props(summary && savingsRateChange(summary), true, true)}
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
  versus?: string
}

type Variation = {
  caption?: ReactNode
  captionClassName?: string
  /** Subiu ou desceu; sem valor, ficou igual ou não há com que comparar. */
  up?: boolean
}

/**
 * A linha "↗ + 9,8 % vs. fevereiro", com a cor de bom ou mau. O sinal fica sempre no texto,
 * para não depender da cor nem da seta. Sem valor anterior (`null`), não há linha.
 */
function variation(
  value: string | number | null | undefined,
  { goodWhenUp, previous, locale, points = false, versus = 'vs.' }: VariationOptions,
): Variation {
  if (value === null || value === undefined) return {}
  const rounded = Math.round(Number(value) * 10) / 10
  if (rounded === 0) return { caption: `igual a ${previous}` }

  const up = rounded > 0
  const Arrow = up ? ArrowUpRight : ArrowDownRight
  return {
    up,
    caption: (
      <>
        <Arrow aria-hidden="true" className="size-3.5 shrink-0" />
        {`${up ? '+' : '−'} ${decimal(Math.abs(rounded), locale)} ${points ? 'p.p.' : '%'} ${versus} ${previous}`}
      </>
    ),
    captionClassName: cn(
      'flex items-center gap-1',
      up === goodWhenUp ? 'text-texto-destaque' : 'text-erro-texto',
    ),
  }
}
