import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

type Props = {
  /** Sem ícone, o rótulo fica sozinho (Importação concluída). */
  icon?: LucideIcon
  label: string
  value: string
  /** A linha pequena por baixo do valor. Sem ela, não há linha. */
  caption?: ReactNode
  valueClassName?: string
  captionClassName?: string
  /** Mais pequeno, em telemóvel e tablet: sem ícone nem legenda. */
  compact?: boolean
}

/** Um indicador (rótulo, valor grande e legenda) dentro de um `<dl>`. Orçamentos, Painel e Importar. */
export function Indicator({
  icon: Icon,
  label,
  value,
  caption,
  valueClassName,
  captionClassName,
  compact = false,
}: Props) {
  if (compact) {
    return (
      <Card className="gap-0 px-3.5 py-3.5">
        <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
        <dd className="mt-1 font-heading text-xl font-semibold wrap-anywhere tabular-nums">
          {value}
        </dd>
      </Card>
    )
  }
  return (
    <Card className="gap-0 px-5 py-4">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {Icon && <Icon aria-hidden="true" className="size-3.5" />}
        {label}
      </dt>
      <dd
        className={cn(
          'mt-2 font-heading text-3xl font-semibold wrap-anywhere tabular-nums',
          valueClassName,
        )}
      >
        {value}
      </dd>
      {caption != null && (
        <dd className={cn('mt-1 text-xs text-muted-foreground', captionClassName)}>{caption}</dd>
      )}
    </Card>
  )
}
