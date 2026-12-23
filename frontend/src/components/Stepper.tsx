import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  steps: readonly string[]
  /** Índice (a começar em 0) do passo atual. Os anteriores ficam feitos. */
  current: number
}

/** Os passos de um assistente, em linha: os feitos com um visto e ligados a verde. */
export function Stepper({ steps, current }: Props) {
  return (
    <ol aria-label="Passos" className="flex items-center">
      {steps.map((label, i) => {
        const done = i < current
        const isCurrent = i === current
        const last = i === steps.length - 1
        return (
          <li
            key={label}
            aria-current={isCurrent ? 'step' : undefined}
            className={cn('flex items-center', !last && 'flex-1')}
          >
            <span
              className={cn(
                'flex shrink-0 items-center gap-2 text-sm whitespace-nowrap',
                isCurrent || done ? 'text-foreground' : 'text-muted-foreground',
                isCurrent || done ? 'font-semibold' : 'font-medium',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-7 place-items-center rounded-full text-xs font-semibold',
                  done && 'bg-acento text-white',
                  isCurrent && 'bg-primary text-primary-foreground',
                  !done && !isCurrent && 'bg-muted text-muted-foreground',
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              {label}
              {done && <span className="sr-only"> (concluído)</span>}
            </span>
            {!last && (
              <span
                aria-hidden="true"
                className={cn('mx-3 h-0.5 min-w-4 flex-1', done ? 'bg-acento' : 'bg-border')}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}
