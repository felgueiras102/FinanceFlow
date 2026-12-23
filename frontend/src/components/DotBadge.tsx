import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const TONES = {
  success: { badge: 'bg-sucesso-fundo text-sucesso-texto', dot: 'bg-acento' },
  muted: { badge: 'bg-secondary text-muted-foreground', dot: 'bg-texto-suave' },
  warning: { badge: 'bg-aviso-fundo text-aviso-texto', dot: 'bg-aviso' },
  info: { badge: 'bg-info-fundo text-info-texto', dot: 'bg-info-texto' },
  danger: { badge: 'bg-erro-fundo text-erro-texto', dot: 'bg-destructive' },
  outline: { badge: 'border-border bg-transparent text-muted-foreground', dot: 'bg-texto-suave' },
} as const

type Props = { tone: keyof typeof TONES; children: ReactNode }

/** Etiqueta de estado com um ponto de cor. O texto diz o estado: a cor só reforça. */
export function DotBadge({ tone, children }: Props) {
  const { badge, dot } = TONES[tone]
  return (
    <Badge variant="secondary" className={cn('h-6 gap-1.5 px-2.5', badge)}>
      <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', dot)} />
      {children}
    </Badge>
  )
}
