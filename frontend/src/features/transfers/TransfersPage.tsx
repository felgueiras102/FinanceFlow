import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { useAccounts } from '@/features/accounts/api'
import { useSession } from '@/features/auth/useSession'
import { useIsMobile } from '@/hooks/use-mobile'
import { today as todayIn } from '@/lib/format'
import { useReturnFocus } from '@/lib/use-return-focus'
import { cn } from '@/lib/utils'
import { useTransfers } from './api'
import { TransferDialog } from './TransferDialog'
import { TransfersList, TransfersTable } from './TransfersTable'

const NEW = 'Nova transferência'

/** Sem entrada no menu: chega-se pelo "Ver todas" da página de Contas. */
export function TransfersPage() {
  const isMobile = useIsMobile()
  const { data: me } = useSession()
  const [search, setSearch] = useSearchParams()
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1)
  const [creating, setCreating] = useState(false)
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()
  const { data, isError, isFetching, isPlaceholderData, refetch } = useTransfers(page)
  // Com as arquivadas, para as transferências antigas mostrarem os nomes.
  const { data: accounts = [] } = useAccounts(true)

  const goTo = (next: number) => setSearch(next === 1 ? {} : { page: String(next) })
  const shared = {
    accounts,
    locale: me?.locale ?? 'pt-PT',
    today: todayIn(me?.timezone),
  }

  function content() {
    if (!data) {
      return isError && !isFetching ? (
        <ErrorState onRetry={() => void refetch()} />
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
          {!!data?.total && (
            <p className="text-sm text-muted-foreground">
              {data.total === 1 ? '1 transferência' : `${data.total} transferências`}
            </p>
          )}
        </div>
        <Button ref={opener} onClick={() => setCreating(true)}>
          {NEW}
        </Button>
      </header>
      {content()}
      <TransferDialog
        open={creating}
        onOpenChange={setCreating}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </section>
  )
}
