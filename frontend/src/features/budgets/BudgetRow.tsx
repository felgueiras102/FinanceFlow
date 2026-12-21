import { createElement, type MouseEvent } from 'react'
import { Progress } from '@/components/ui/progress'
import { categoryIcon } from '@/features/categories/icon'
import { moneyCompact } from '@/lib/format'
import { cn } from '@/lib/utils'
import { budgetStatus, type BudgetLevel } from './budgetStatus'
import type { Budget } from './types'

const TEXT: Record<BudgetLevel, string> = {
  ok: 'text-muted-foreground',
  warning: 'text-aviso-texto',
  over: 'font-medium text-erro-texto',
}

type Props = {
  budget: Budget
  locale: string
  /** Com ele, o nome da categoria é um botão que cobre a linha toda (abre "Editar orçamento"). */
  onEdit?: (event: MouseEvent<HTMLButtonElement>) => void
}

/**
 * Uma linha de orçamento: categoria, "168 € de 150 €", a barra e o estado em texto.
 * Usa o `percent` da API, para os valores coincidirem. O painel também a usa, sem `onEdit`.
 *
 * O botão não envolve a barra: dentro de um botão, o leitor de ecrã não anunciaria a barra.
 * Em vez disso, o botão estica-se por cima da linha (after:absolute).
 */
export function BudgetRow({ budget, locale, onEdit }: Props) {
  const status = budgetStatus(budget.percent, budget.remaining)
  const fmt = (value: string | number) => moneyCompact(value, locale, budget.currency)
  const name = budget.categoryName

  return (
    <div
      className={cn(
        'group relative',
        onEdit &&
          '-mx-2 rounded-md px-2 py-1.5 hover:bg-muted/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {createElement(categoryIcon(name), {
            'aria-hidden': true,
            className: 'size-4 shrink-0',
          })}
          {onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Editar orçamento de ${name}`}
              // a linha toda abre a edição: o cursor e o sublinhado dizem-no
              className="cursor-pointer truncate text-left text-sm font-medium underline-offset-2 outline-none group-hover:underline after:absolute after:inset-0 after:rounded-md"
            >
              {name}
            </button>
          ) : (
            <span className="truncate text-sm font-medium">{name}</span>
          )}
        </div>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {fmt(budget.spent)} de {fmt(budget.limit)}
        </span>
      </div>
      <Progress
        className="mt-2"
        value={Math.min(budget.percent, 100)}
        getValueLabel={() => `${budget.percent} %`}
        indicatorClassName={status.indicatorClassName}
        aria-label={`${name}: ${budget.percent} % do orçamento usado`}
      />
      <p className={cn('mt-1.5 text-xs', TEXT[status.level])}>
        {status.level === 'over'
          ? `Excedido em ${fmt(Math.abs(Number(budget.remaining)))}`
          : `${budget.percent} % · restam ${fmt(budget.remaining)}`}
        {status.level === 'warning' && ` · ${status.label}`}
      </p>
    </div>
  )
}
