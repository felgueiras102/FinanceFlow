import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { DotBadge } from '@/components/DotBadge'
import { EmptyState, ErrorState, RefreshError, TableSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAccounts } from '@/features/accounts/api'
import { Notice } from '@/features/auth/Notice'
import { useFormat } from '@/lib/useFormat'
import { TABLE_FRAME, TABLE_HEAD_ROW } from '@/features/transactions/tableStyles'
import { useIsMobile } from '@/hooks/use-mobile'
import { today as todayIn } from '@/lib/format'
import { pageParam } from '@/lib/search-params'
import { cn } from '@/lib/utils'
import { useImports } from './api'
import { DiscardImportDialog } from './DiscardImportDialog'
import { uploadedAt } from './format'
import type { ImportListItem, ImportStatus } from './types'

const NEW = 'Importar extrato'

const STATUS: Record<ImportStatus, { label: string; tone: 'success' | 'warning' | 'muted' }> = {
  CONFIRMED: { label: 'Confirmada', tone: 'success' },
  UPLOADED: { label: 'Por confirmar', tone: 'warning' },
  VALIDATED: { label: 'Por confirmar', tone: 'warning' },
  EXPIRED: { label: 'Expirada', tone: 'muted' },
}

/**
 * "Ver" uma confirmada; "Continuar" ou "Descartar" uma por confirmar; uma expirada já não tem nada
 * para ver.
 */
function RowActions({ item, onDiscard }: { item: ImportListItem; onDiscard: () => void }) {
  if (item.status === 'EXPIRED') return <span className="text-muted-foreground">—</span>
  const label = item.status === 'CONFIRMED' ? 'Ver' : 'Continuar'
  return (
    <div className="flex items-center gap-x-3 gap-y-1 whitespace-nowrap md:max-xl:flex-col md:max-xl:items-start">
      <Link
        to={`/imports/${item.id}`}
        aria-label={`${label}: ${item.filename}`}
        className="font-semibold text-texto-destaque hover:underline"
      >
        {label}
      </Link>
      {item.status !== 'CONFIRMED' && (
        <button
          type="button"
          aria-label={`Descartar: ${item.filename}`}
          onClick={onDiscard}
          className="rounded-sm font-semibold text-destructive outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Descartar
        </button>
      )}
    </div>
  )
}

/** Figma "Histórico de importações". */
export function ImportsPage() {
  const isMobile = useIsMobile()
  const [search, setSearch] = useSearchParams()
  const page = pageParam(search.get('page'))
  const { data, isError, isFetching, isPlaceholderData, refetch } = useImports(page)
  const accounts = useAccounts(true)
  const [discarding, setDiscarding] = useState<string | null>(null)

  const { locale, timeZone } = useFormat()
  const today = todayIn(timeZone)
  const accountName = (id: string) => accounts.data?.find((a) => a.id === id)?.name ?? '—'
  const when = (item: ImportListItem) => uploadedAt(item.createdAt, locale, timeZone, today)
  const imported = (item: ImportListItem) =>
    item.status === 'CONFIRMED' ? String(item.imported) : '—'

  const newButton = (variant?: 'outline') => (
    <Button className="max-md:w-full" variant={variant} asChild>
      <Link to="/imports/new">{NEW}</Link>
    </Button>
  )

  function content() {
    if (!data) {
      return isError && !isFetching ? (
        <ErrorState what="as importações" onRetry={() => void refetch()} />
      ) : (
        <TableSkeleton rows={5} />
      )
    }
    if (data.total === 0) {
      return (
        <div className="rounded-xl bg-card px-4 ring-1 ring-foreground/10">
          <EmptyState
            title="Ainda não importaste nenhum extrato"
            description="Descarrega o CSV no site do teu banco e revê as linhas antes de as gravar."
            action={newButton('outline')}
          />
        </div>
      )
    }
    if (data.items.length === 0) {
      return (
        <div className="rounded-xl bg-card px-4 ring-1 ring-foreground/10">
          <EmptyState
            title="Esta página já não tem importações"
            action={
              <Button variant="outline" onClick={() => setSearch({})}>
                Ir para a primeira página
              </Button>
            }
          />
        </div>
      )
    }
    const pages = Math.ceil(data.total / data.limit)
    return (
      <div className={cn('space-y-4 transition-opacity', isPlaceholderData && 'opacity-60')}>
        {isMobile ? (
          <ul className="divide-y rounded-xl bg-card px-4 ring-1 ring-foreground/10">
            {data.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate font-medium">{item.filename}</p>
                  <p className="text-xs text-muted-foreground">
                    {accountName(item.accountId)} · {when(item)} · {item.totalRows} linhas
                  </p>
                  <DotBadge tone={STATUS[item.status].tone}>{STATUS[item.status].label}</DotBadge>
                </div>
                <RowActions item={item} onDiscard={() => setDiscarding(item.id)} />
              </li>
            ))}
          </ul>
        ) : (
          <div className={TABLE_FRAME}>
            <Table>
              <TableCaption className="sr-only">Os extratos que carregaste</TableCaption>
              <TableHeader className="bg-muted">
                <TableRow className={cn(TABLE_HEAD_ROW, '*:px-2 xl:*:px-3')}>
                  <TableHead scope="col" className="w-[35%]">
                    Ficheiro
                  </TableHead>
                  <TableHead scope="col" className="max-xl:hidden">
                    Conta
                  </TableHead>
                  <TableHead scope="col">Carregado</TableHead>
                  <TableHead scope="col" className="text-right">
                    Linhas
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Importadas
                  </TableHead>
                  <TableHead scope="col">Estado</TableHead>
                  <TableHead scope="col">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((item) => (
                  <TableRow key={item.id} className="*:px-2 *:py-2.5 xl:*:px-3">
                    <TableCell className="font-medium">
                      {/* nomes longos cortados; o nome inteiro fica na dica */}
                      <span title={item.filename} className="block max-w-36 truncate xl:max-w-80">
                        {item.filename}
                      </span>
                      {/* sem largura para a coluna "Conta", a conta vem aqui */}
                      <span className="block max-w-36 truncate text-xs font-normal text-muted-foreground xl:hidden">
                        {accountName(item.accountId)}
                      </span>
                    </TableCell>
                    <TableCell className="max-xl:hidden">{accountName(item.accountId)}</TableCell>
                    <TableCell>{when(item)}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.totalRows}</TableCell>
                    <TableCell className="text-right tabular-nums">{imported(item)}</TableCell>
                    <TableCell>
                      <DotBadge tone={STATUS[item.status].tone}>
                        {STATUS[item.status].label}
                      </DotBadge>
                    </TableCell>
                    <TableCell className="w-px">
                      <RowActions item={item} onDiscard={() => setDiscarding(item.id)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Paginação" className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              Página {data.page} de {pages}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => setSearch(page - 1 > 1 ? { page: String(page - 1) } : {})}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                disabled={page >= pages}
                onClick={() => setSearch({ page: String(page + 1) })}
              >
                Seguinte
              </Button>
            </div>
          </nav>
        )}
      </div>
    )
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Importações</h1>
          <p className="text-sm text-muted-foreground">Os extratos que carregaste</p>
        </div>
        {newButton()}
      </header>
      {data && isError && !isFetching && <RefreshError onRetry={() => void refetch()} />}
      {content()}
      <Notice tone="info">
        O que não confirmares em 24 horas expira e o ficheiro é apagado. Nada fica a meio.
      </Notice>
      <DiscardImportDialog id={discarding} onOpenChange={(open) => !open && setDiscarding(null)} />
    </section>
  )
}
