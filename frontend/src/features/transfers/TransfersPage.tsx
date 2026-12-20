import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { FilterSelect } from '@/components/FilterSelect'
import { EmptyState, ErrorState, RefreshError, TableSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { SelectItem } from '@/components/ui/select'
import { useAccounts } from '@/features/accounts/api'
import { useFormat } from '@/lib/useFormat'
import { PeriodFilter } from '@/features/transactions/PeriodFilter'
import { lastMonths, periodPresets, type Period } from '@/features/transactions/period'
import { useIsMobile } from '@/hooks/use-mobile'
import { today as todayIn } from '@/lib/format'
import { useReturnFocus } from '@/lib/use-return-focus'
import { cn } from '@/lib/utils'
import { useTransfers } from './api'
import { TransferDialog } from './TransferDialog'
import { TransfersList, TransfersTable } from './TransfersTable'

const NEW = 'Nova transferência'

/** Uma data válida YYYY-MM-DD; qualquer outra coisa escrita à mão no endereço é ignorada. */
const date = (value: string | null) =>
  value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined

/**
 * Os filtros vivem no endereço. Sem período no endereço, são os últimos 3 meses;
 * "Todo o período" fica como ?period=all, para não voltar ao período por omissão.
 */
function useTransferFilters(today: string) {
  const [params, setParams] = useSearchParams()
  const recent = lastMonths(today, 3)
  const [from, to] = [date(params.get('from')), date(params.get('to'))]
  const period: Period =
    params.get('period') === 'all'
      ? {}
      : from || to
        ? { from, to }
        : { from: recent.from, to: recent.to }
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1)
  const accountId = params.get('accountId') || undefined

  /** Qualquer filtro novo volta à página 1. */
  const update = (patch: { accountId?: string; period?: Period; page?: number }) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('page')
      if ('accountId' in patch) {
        if (patch.accountId) next.set('accountId', patch.accountId)
        else next.delete('accountId')
      }
      if (patch.period) {
        for (const key of ['from', 'to', 'period']) next.delete(key)
        const { from, to } = patch.period
        if (!from && !to) next.set('period', 'all')
        else if (from !== recent.from || to !== recent.to) {
          if (from) next.set('from', from)
          if (to) next.set('to', to)
        }
      }
      if (patch.page && patch.page > 1) next.set('page', String(patch.page))
      return next
    })

  return { page, accountId, period, presets: [recent, ...periodPresets(today)], update }
}

/** Sem entrada no menu: chega-se pelo "Ver todas" da página de Contas. */
export function TransfersPage() {
  const isMobile = useIsMobile()
  const { locale, timeZone } = useFormat()
  const today = todayIn(timeZone)
  const filters = useTransferFilters(today)
  const { page, accountId, period, update } = filters
  const [creating, setCreating] = useState(false)
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()
  const { data, isError, isFetching, isPlaceholderData, refetch } = useTransfers({
    page,
    accountId,
    ...period,
  })
  // Com as arquivadas, para as transferências antigas mostrarem os nomes.
  const { data: accounts = [] } = useAccounts(true)

  const goTo = (next: number) => update({ page: next })
  const shared = { accounts, locale, today }

  function content() {
    if (!data) {
      return isError && !isFetching ? (
        <ErrorState what="as transferências" onRetry={() => void refetch()} />
      ) : (
        <TableSkeleton rows={6} />
      )
    }
    if (data.items.length === 0) {
      return (
        <div className="rounded-xl bg-card px-4 ring-1 ring-foreground/10">
          {data.total > 0 ? (
            <EmptyState
              title="Esta página já não tem transferências"
              action={
                <Button variant="outline" onClick={() => goTo(1)}>
                  Ir para a primeira página
                </Button>
              }
            />
          ) : accountId || period.from || period.to ? (
            <EmptyState
              title="Nenhuma transferência com estes filtros"
              action={
                <Button
                  variant="outline"
                  onClick={() => update({ accountId: undefined, period: {} })}
                >
                  Ver todas as transferências
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="Ainda não fizeste transferências"
              description={`Usa o botão «${NEW}» para mover dinheiro entre as tuas contas.`}
            />
          )}
        </div>
      )
    }

    const pages = Math.ceil(data.total / data.limit)
    return (
      <div className={cn('space-y-4 transition-opacity', isPlaceholderData && 'opacity-60')}>
        {isMobile ? (
          <TransfersList transfers={data.items} {...shared} />
        ) : (
          <TransfersTable transfers={data.items} {...shared} />
        )}
        {pages > 1 && (
          <nav aria-label="Paginação" className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              Página {data.page} de {pages}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" disabled={page <= 1} onClick={() => goTo(page - 1)}>
                Anterior
              </Button>
              <Button variant="outline" disabled={page >= pages} onClick={() => goTo(page + 1)}>
                Seguinte
              </Button>
            </div>
          </nav>
        )}
      </div>
    )
  }

  return (
    <section className="space-y-4">
      <nav aria-label="Caminho" className="text-sm text-muted-foreground">
        <ol className="flex items-center gap-1.5">
          <li>
            <Link to="/accounts" className="hover:text-foreground hover:underline">
              Contas
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-foreground">
            Transferências
          </li>
        </ol>
      </nav>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Transferências</h1>
          <p className="text-sm text-muted-foreground">
            Movimentos entre as tuas contas. Não contam como receita nem como despesa.
          </p>
        </div>
        <Button ref={opener} onClick={() => setCreating(true)}>
          {NEW}
        </Button>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="Conta"
          all="todas"
          value={accountId}
          selected={accounts.find((a) => a.id === accountId)?.name}
          onChange={(next) => update({ accountId: next })}
        >
          {accounts.map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.archived ? `${a.name} (arquivada)` : a.name}
            </SelectItem>
          ))}
        </FilterSelect>
        <PeriodFilter
          value={period}
          onChange={(next) => update({ period: next })}
          locale={locale}
          today={today}
          presets={filters.presets}
        />
      </div>
      {data && isError && !isFetching && <RefreshError onRetry={() => void refetch()} />}
      {content()}
      <TransferDialog
        open={creating}
        onOpenChange={setCreating}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </section>
  )
}
