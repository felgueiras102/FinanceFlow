import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Stepper } from '@/components/Stepper'
import { Progress } from '@/components/ui/progress'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { STEP_HINT, STEPS } from './steps'

type Props = {
  /** 0 a 3. Sem passo (concluída, expirada, email por confirmar), não há indicador. */
  step?: number | null
  /** O ficheiro, no caminho "Importar CSV / extrato.csv". */
  filename?: string
  title?: string
  /** Sem passo, a frase por baixo do título. */
  subtitle?: string
  children: ReactNode
}

/**
 * O cabeçalho comum do assistente (Figma "Importar extrato"). O título recebe o foco quando o
 * passo muda, para quem usa um leitor de ecrã saber que a página mudou.
 */
export function WizardShell({
  step = null,
  filename,
  title = 'Importar extrato',
  subtitle,
  children,
}: Props) {
  const isMobile = useIsMobile()
  const heading = useRef<HTMLHeadingElement>(null)
  const key = `${title}|${step}`
  const previous = useRef(key)

  useEffect(() => {
    if (previous.current !== key) heading.current?.focus()
    previous.current = key
  }, [key])

  const hasStep = step !== null
  // em telemóvel o cabeçalho da app já diz "Importar extrato" (Figma "Telemóvel · Rever")
  const compact = isMobile && hasStep
  const stepText = hasStep
    ? `Passo ${step + 1} de ${STEPS.length} · ${isMobile ? STEPS[step] : STEP_HINT[step]}`
    : subtitle

  return (
    // em telemóvel, o espaço em baixo deixa os botões fixos fora do conteúdo
    <section className={cn('space-y-5', hasStep && 'pb-36 md:pb-0')}>
      <header className="space-y-1">
        {filename && !compact && (
          <nav aria-label="Caminho" className="text-xs text-muted-foreground">
            <ol className="flex min-w-0 items-center gap-1">
              <li className="shrink-0">
                <Link to="/imports" className="hover:text-foreground hover:underline">
                  Importar CSV
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="truncate">
                {filename}
              </li>
            </ol>
          </nav>
        )}
        <h1
          ref={heading}
          tabIndex={-1}
          className={cn('text-3xl font-semibold outline-none', compact && 'sr-only')}
        >
          {title}
        </h1>
        {stepText && (
          <p className={cn('text-sm', compact ? 'font-semibold' : 'text-muted-foreground')}>
            {stepText}
          </p>
        )}
      </header>
      {hasStep &&
        (isMobile ? (
          <Progress
            value={((step + 1) / STEPS.length) * 100}
            aria-label={`Passo ${step + 1} de ${STEPS.length}`}
            className="h-2"
          />
        ) : (
          <Stepper steps={STEPS} current={step} />
        ))}
      {children}
    </section>
  )
}

/**
 * Os botões do fim de cada passo: à direita no computador; em telemóvel, fixos no fundo, a toda a
 * largura e com o principal por cima (Figma "Telemóvel · Rever").
 */
export function WizardActions({ start, children }: { start?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-[0.8125rem] text-muted-foreground">{start}</div>
      <div className="fixed inset-x-0 bottom-0 z-10 flex flex-col-reverse gap-2 border-t bg-background p-4 *:w-full md:static md:flex-row md:border-0 md:bg-transparent md:p-0 md:*:w-auto">
        {children}
      </div>
    </div>
  )
}
