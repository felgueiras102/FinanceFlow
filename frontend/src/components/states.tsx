import type { ReactNode } from 'react'
import { TriangleAlert, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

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
  /** Parte a descrição em linhas curtas, quando é longa. */
  narrow?: boolean
}

export function EmptyState({ title, description, action, icon: Icon, narrow }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-5 py-16 text-center text-muted-foreground">
      {Icon && (
        <span className="flex size-14 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Icon aria-hidden="true" className="size-6" />
        </span>
      )}
      {description ? (
        <div className="space-y-2">
          <p className="font-heading text-[1.375rem] leading-tight font-semibold text-foreground">
            {title}
          </p>
          <p className={cn('text-sm', narrow && 'mx-auto max-w-md')}>{description}</p>
        </div>
      ) : (
        <p>{title}</p>
      )}
      {action}
    </div>
  )
}

type ErrorStateProps = {
  /** O que falhou, depois de "Não foi possível carregar" (ex.: "as contas"). */
  what?: string
  onRetry: () => void
}

/**
 * A API falhou e não há nada para mostrar (Figma "Erro ao carregar"). Diz o que falhou e que os
 * dados estão guardados: uma lista vazia ("Ainda não tens contas") seria um susto.
 */
export function ErrorState({ what = 'os dados', onRetry }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-4 rounded-xl bg-card px-6 py-12 text-center ring-1 ring-foreground/10"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <TriangleAlert aria-hidden="true" className="size-5" />
      </span>
      <div className="space-y-1">
        <p className="font-heading text-lg font-semibold">Não foi possível carregar {what}</p>
        <p className="text-sm text-muted-foreground">
          Os teus dados estão guardados. Tenta de novo daqui a pouco.
        </p>
      </div>
      <Button onClick={onRetry}>Tentar de novo</Button>
    </div>
  )
}

/**
 * Os dados já estão no ecrã mas a atualização falhou: ficam, com este aviso por cima,
 * em vez de serem trocados pelo erro.
 */
export function RefreshError({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-aviso-fundo px-4 py-3 text-[0.8125rem] text-aviso-texto"
    >
      <p className="flex items-center gap-3">
        <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-aviso" />
        Não foi possível atualizar. Estás a ver os dados de há pouco.
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  )
}
