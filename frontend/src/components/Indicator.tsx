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
}

/** Um indicador (rótulo, valor grande e legenda) dentro de um `<dl>`. Orçamentos, Painel e Importar. */
export function Indicator({
  icon: Icon,
  label,
  value,
  caption,
  valueClassName,
  captionClassName,
}: Props) {
  return (
    <Card className="gap-0 px-5 py-4">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {Icon && <Icon aria-hidden="true" className="size-3.5" />}
        {label}
      </dt>
      <dd className={cn('mt-2 font-heading text-3xl font-semibold tabular-nums', valueClassName)}>
        {value}
      </dd>
      {caption != null && (
        <dd className={cn('mt-1 text-xs text-muted-foreground', captionClassName)}>{caption}</dd>
      )}
    </Card>
  )
}
