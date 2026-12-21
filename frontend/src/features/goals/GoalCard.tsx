import { createElement, type MouseEvent } from 'react'
import { DotBadge } from '@/components/DotBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { money } from '@/lib/format'
import { cn } from '@/lib/utils'
import { daysUntil } from './daysUntil'
import { deadlineLabel } from './format'
import { goalIcon } from './goalIcon'
import type { SavingsGoal } from './types'

type Props = {
  goal: SavingsGoal
  locale: string
  /** Hoje (YYYY-MM-DD) no fuso do utilizador, para saber se o prazo já passou. */
  today: string
  /** O nome é um botão que cobre o cartão todo e abre "Editar objetivo". */
  onEdit: (event: MouseEvent<HTMLButtonElement>) => void
  onContribute: (event: MouseEvent<HTMLButtonElement>) => void
}

/**
 * Um objetivo: o que já se reservou, a barra e o que falta.
 * Um objetivo atingido fica destacado com a etiqueta "Atingido" (o texto diz o estado; a borda e o
 * verde só reforçam) e deixa de ter "Contribuir".
 *
 * Como na BudgetRow, o botão do nome estica-se por cima do cartão (after:absolute) em vez de o
 * envolver: dentro de um botão, o leitor de ecrã não anunciaria a barra.
 */
export function GoalCard({ goal, locale, today, onEdit, onContribute }: Props) {
  const achieved = goal.status === 'ACHIEVED'
  const fmt = (value: string) => money(value, locale, goal.currency)
  const overdue = !achieved && goal.targetDate !== null && daysUntil(goal.targetDate, today) < 0
  const percent = `${goal.progressPercent} %`

  return (
    <Card
      className={cn(
        'group relative h-full gap-0 px-5 py-5 hover:bg-muted/30 has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
        achieved && 'border border-acento ring-1 ring-acento',
      )}
    >
      <div className="flex items-start gap-3">
        <span className="shrink-0 rounded-lg bg-accent p-2 text-accent-foreground">
          {createElement(goalIcon(goal.name), { 'aria-hidden': true, className: 'size-4' })}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-sm leading-snug font-semibold wrap-anywhere">
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Editar objetivo ${goal.name}`}
              // o cartão todo abre a edição: o cursor e o sublinhado dizem-no
              className="cursor-pointer text-left underline-offset-2 outline-none group-hover:underline after:absolute after:inset-0 after:rounded-xl"
            >
              {goal.name}
            </button>
          </h2>
          {achieved ? (
            // a API não diz quando foi atingido (não há achievedAt)
            <p className="text-xs text-muted-foreground">Objetivo atingido</p>
          ) : (
            goal.targetDate && (
              <p className="text-xs text-muted-foreground">
                Prazo: {deadlineLabel(goal.targetDate, locale)}
              </p>
            )
          )}
        </div>
        {achieved ? (
          <DotBadge tone="success">Atingido</DotBadge>
        ) : (
          <Button
            variant="outline"
            className="relative z-10 shrink-0"
            aria-label={`Contribuir para ${goal.name}`}
            onClick={onContribute}
          >
            Contribuir
          </Button>
        )}
      </div>

      <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
        <span className="font-heading text-3xl font-semibold tabular-nums">
          {fmt(goal.contributed)}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          de {fmt(goal.targetAmount)}
        </span>
      </p>
      <Progress
        className="mt-3 h-2"
        value={Math.min(goal.progressPercent, 100)}
        getValueLabel={() => percent}
        aria-label={`${goal.name}: ${percent} do objetivo`}
      />
      <p
        className={cn(
          'mt-3 text-xs tabular-nums',
          achieved ? 'font-medium text-texto-destaque' : 'text-muted-foreground',
        )}
      >
        {percent} · {achieved ? 'Objetivo atingido' : `Faltam ${fmt(goal.remaining)}`}
        {overdue && <span className="text-aviso-texto"> · prazo terminado</span>}
      </p>
    </Card>
  )
}
