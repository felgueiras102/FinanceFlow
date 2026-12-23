import { useState } from 'react'
import { ReceiptText, Search } from 'lucide-react'
import { Link } from 'react-router'
import { dataFallback } from '@/components/data-fallback'
import { FloatingAddButton } from '@/components/FloatingAddButton'
import { EmptyState, ErrorState, RefreshError, TableSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { useAccounts } from '@/features/accounts/api'
import { useFormat } from '@/lib/useFormat'
import { useCategories } from '@/features/categories/api'
import { useIsMobile } from '@/hooks/use-mobile'
import { money, today as todayIn } from '@/lib/format'
import { useReturnFocus } from '@/lib/use-return-focus'
import { cn } from '@/lib/utils'
import { useTransactions } from './api'
import { betweenDates, fullMonthName } from './period'
import { TransactionFiltersBar } from './TransactionFiltersBar'
import { TransactionFormDialog } from './TransactionFormDialog'
import { TransactionsList, TransactionsTable } from './TransactionsTable'
import { useTransactionFilters } from './useTransactionFilters'

const ADD = 'Adicionar transação'

const SORT_LABEL: Record<string, string> = {
  'date-desc': 'ordenado por data (mais recentes)',
  'date-asc': 'ordenado por data (mais antigas)',
  'amount-desc': 'ordenado por montante (maiores)',
  'amount-asc': 'ordenado por montante (menores)',
}

export function TransactionsPage() {
  const isMobile = useIsMobile()
  const { locale, timeZone, currency } = useFormat()
  const today = todayIn(timeZone)
  const { filters, defaultPeriod, update, clear } = useTransactionFilters(today)
  const [creating, setCreating] = useState(false)
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()
  const { data, isError, isFetching, isPlaceholderData, refetch } = useTransactions(filters)
  // Com as arquivadas, para as transações antigas mostrarem os nomes.
  const accounts = useAccounts(true)
  const categories = useCategories(true)

  const shared = { accounts: accounts.data ?? [], categories: categories.data ?? [], locale, today }
  const formFallback = dataFallback('as contas e as categorias', accounts, categories)
  const month = fullMonthName(filters, locale, today)
  // o mês atual, quando é só o período por omissão, não conta como filtro escolhido
  const { page: _page, sort: _sort, direction: _direction, from, to, ...others } = filters
  const isFiltered = Object.values(others).some(Boolean) || (!defaultPeriod && !!(from || to))

  function summary() {
    if (!data) return undefined
    if (data.total === 0) return isFiltered ? 'Nenhum resultado com estes filtros' : undefined
    const count = data.total === 1 ? '1 transação' : `${data.total} transações`
    const net = Number(data.net)
    const balance = `saldo do período ${net > 0 ? '+ ' : ''}${money(data.net, locale, currency)}`
    return `${month ? `${count} em ${month}` : count} · ${balance}`
  }

  function content() {
    if (!data) {
      return isError && !isFetching ? (
        <ErrorState what="as transações" onRetry={() => void refetch()} />
      ) : (
        <TableSkeleton rows={8} />
      )
    }
    if (data.items.length === 0) {
      return (
        <div className="rounded-xl bg-card px-4 ring-1 ring-foreground/10">
          {data.total > 0 ? (
            <EmptyState
              title="Esta página já não tem transações"
              action={
                <Button variant="outline" onClick={() => update({ page: 1 })}>
                  Ir para a primeira página
                </Button>
              }
            />
          ) : isFiltered ? (
            <EmptyState
              icon={Search}
              title="Não encontrámos transações"
              description={`${[
                `Nada corresponde ${filters.q ? `a "${filters.q}"` : 'aos filtros'}`,
                betweenDates(filters, locale, today),
              ]
                .filter(Boolean)
                .join(' ')}. Experimenta outro período ou menos filtros.`}
              action={
                <Button variant="outline" onClick={clear}>
                  Limpar filtros
                </Button>
              }
            />
          ) : defaultPeriod ? (
            <EmptyState
              icon={ReceiptText}
              title={`Sem transações em ${month}`}
              description="Os movimentos de outros meses estão em «Todo o período»."
              action={
                <Button
                  variant="outline"
                  onClick={() => update({ from: undefined, to: undefined })}
                >
                  Ver todo o período
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={ReceiptText}
              title="Ainda não tens transações"
              description={`Usa o botão «${ADD}» para registar a primeira.`}
            />
          )}
        </div>
      )
    }

    const pages = Math.ceil(data.total / data.limit)
    const first = (data.page - 1) * data.limit + 1
    const last = first + data.items.length - 1
    return (
      <div className={cn('space-y-4 transition-opacity', isPlaceholderData && 'opacity-60')}>
        {isMobile ? (
          <TransactionsList transactions={data.items} formFallback={formFallback} {...shared} />
        ) : (
          <TransactionsTable
            transactions={data.items}
            filters={filters}
            update={update}
            formFallback={formFallback}
            {...shared}
          />
        )}
        <nav aria-label="Paginação" className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            A mostrar {first === last ? first : `${first}–${last}`} de {data.total} ·{' '}
            {SORT_LABEL[`${filters.sort ?? 'date'}-${filters.direction ?? 'desc'}`]}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={filters.page <= 1}
              onClick={() => update({ page: filters.page - 1 })}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              disabled={filters.page >= pages}
              onClick={() => update({ page: filters.page + 1 })}
            >
              Seguinte
            </Button>
          </div>
        </nav>
      </div>
    )
  }

  return (
    // em telemóvel, o espaço em baixo deixa o botão flutuante fora da paginação
    <section className="space-y-4 pb-20 md:pb-0">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Transações</h1>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {summary()}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link to={`/imports/new${filters.accountId ? `?accountId=${filters.accountId}` : ''}`}>
              Importar CSV
            </Link>
          </Button>
          {isMobile ? (
            <FloatingAddButton ref={opener} label={ADD} onClick={() => setCreating(true)} />
          ) : (
            <Button ref={opener} aria-label={ADD} onClick={() => setCreating(true)}>
              {/* entre 768 e 1023 px há menos espaço (Figma "Tablet · transações") */}
              <span>
                Adicionar<span className="hidden lg:inline"> transação</span>
              </span>
            </Button>
          )}
        </div>
      </header>
      <TransactionFiltersBar filters={filters} update={update} isMobile={isMobile} {...shared} />
      {data && isError && !isFetching && <RefreshError onRetry={() => void refetch()} />}
      {content()}
      <TransactionFormDialog
        accounts={shared.accounts}
        categories={shared.categories}
        fallback={formFallback}
        open={creating}
        onOpenChange={setCreating}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </section>
  )
}
