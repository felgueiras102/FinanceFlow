import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

export function TableSkeleton({ rows }: { rows: number }) {
  return (
    <div role="status" className="space-y-2">
      <span className="sr-only">A carregar…</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-11" />
      ))}
    </div>
  )
}

type EmptyStateProps = {
  title: string
  description?: string
  action?: ReactNode
  /** Ícone decorativo num círculo, por cima do título. */
  icon?: LucideIcon
}

export function EmptyState({ title, description, action, icon: Icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center text-muted-foreground">
      {Icon && (
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Icon aria-hidden="true" className="size-5" />
        </span>
      )}
      {description ? (
        <div className="space-y-1">
          <p className="font-heading text-lg font-semibold text-foreground">{title}</p>
          <p className="text-sm">{description}</p>
        </div>
      ) : (
        <p>{title}</p>
      )}
      {action}
    </div>
  )
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-4 py-12 text-center">
      <p>Não foi possível carregar os dados.</p>
      <Button variant="outline" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  )
}
