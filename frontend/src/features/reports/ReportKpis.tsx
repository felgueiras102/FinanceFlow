import { ArrowDownRight, ArrowUpRight, Tag, Wallet } from 'lucide-react'
import { Indicator } from '@/components/Indicator'
import { categoryIcon } from '@/features/categories/icon'
import { savingsRate } from '@/features/dashboard/kpis'
import type { ReportSummary } from '@/features/dashboard/types'
import { unitNoun, unitOf, type Period } from '@/features/period/period'
import { decimal, money } from '@/lib/format'
import { cn } from '@/lib/utils'
import { percentText } from './format'
import type { CategoryReport } from './types'

type Props = {
  summary: ReportSummary
  /** As despesas por categoria, para "Maior categoria". Sem elas (a carregar ou com erro), "—". */
  expenses?: CategoryReport
  period: Period
  locale: string
}

/** Os quatro indicadores do topo (Figma "Relatórios"), num `<dl>`. */
export function ReportKpis({ summary, expenses, period, locale }: Props) {
  const fmt = (value: string) => money(value, locale, summary.currency)
  // "vs. trimestre anterior", como no Figma
  const previous = `${unitNoun(unitOf(period))} anterior`
  const { current, change } = summary
  const rate = savingsRate(current.income, current.net)
  const top = expenses?.items[0]

  return (
    <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Indicator
        icon={ArrowUpRight}
        label="Receitas"
        value={fmt(current.income)}
        {...variation(change.income, { goodWhenUp: true, previous, locale })}
      />
      <Indicator
        icon={ArrowDownRight}
        label="Despesas"
        value={fmt(current.expense)}
        {...variation(change.expense, { goodWhenUp: false, previous, locale })}
      />
      <Indicator
        icon={Wallet}
        label="Poupado"
        value={fmt(current.net)}
        // sem receitas não há percentagem: não se divide por zero
        caption={rate === null ? undefined : `${percentText(rate, locale)} das receitas`}
      />
      <Indicator
        icon={top ? categoryIcon(top.name) : Tag}
        label="Maior categoria"
        value={top?.name ?? '—'}
        valueClassName="truncate"
        caption={
          top
            ? `${fmt(top.total)} · ${percentText(Number(top.percent), locale, 0)}`
            : expenses && 'Sem despesas no período'
        }
      />
    </dl>
  )
}

type VariationOptions = {
  /** Nas despesas, subir é mau. */
  goodWhenUp: boolean
  /** "trimestre anterior" */
  previous: string
  locale: string
}

/**
 * A linha "↗ + 2,3 % vs. trimestre anterior", com o aspeto da do Painel: a cor diz se é bom
 * ou mau e o sinal fica sempre no texto. Sem valor anterior (`null`), não há linha.
 */
function variation(value: string | null, { goodWhenUp, previous, locale }: VariationOptions) {
  if (value === null) return {}
  const rounded = Math.round(Number(value) * 10) / 10
  if (rounded === 0) return { caption: `igual ao ${previous}` }

  const up = rounded > 0
  const Arrow = up ? ArrowUpRight : ArrowDownRight
  return {
    caption: (
      <>
        <Arrow aria-hidden="true" className="size-3.5 shrink-0" />
        {`${up ? '+' : '−'} ${decimal(Math.abs(rounded), locale)} % vs. ${previous}`}
      </>
    ),
    captionClassName: cn(
      'flex items-center gap-1',
      up === goodWhenUp ? 'text-texto-destaque' : 'text-erro-texto',
    ),
  }
}
