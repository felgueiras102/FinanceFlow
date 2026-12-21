import { Link } from 'react-router'
import { ErrorState, TableSkeleton } from '@/components/states'
import type { Account } from '@/features/accounts/types'
import { useIsMobile } from '@/hooks/use-mobile'
import { today } from '@/lib/format'
import { useTransfers } from './api'
import { TransfersList, TransfersTable } from './TransfersTable'

type Props = { accounts: Account[]; locale: string; timezone?: string }

/** As 3 últimas transferências, num cartão por baixo dos das contas, já com as ações. */
export function RecentTransfers({ accounts, locale, timezone }: Props) {
  const isMobile = useIsMobile()
  const { data, isError, isFetching, refetch } = useTransfers({ page: 1, limit: 3 })

  function content() {
    if (!data) {
      return isError && !isFetching ? (
        <ErrorState what="as transferências" onRetry={() => void refetch()} />
      ) : (
        <TableSkeleton rows={3} />
      )
    }
    if (data.items.length === 0) {
      return <p className="text-sm text-muted-foreground">Ainda não fizeste transferências.</p>
    }
    const props = { transfers: data.items, accounts, locale, today: today(timezone) }
    // ao lado do "Saldo por conta" a coluna é estreita: a tabela compacta cabe sem barra horizontal
    return isMobile ? <TransfersList {...props} /> : <TransfersTable {...props} compact />
  }

  return (
    <section
      aria-labelledby="recent-transfers"
      className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
    >
      <div className="flex items-center justify-between gap-4">
        <h2 id="recent-transfers" className="text-lg font-semibold">
          Transferências recentes
        </h2>
        {!!data?.total && (
          <Link to="/transfers" className="text-sm font-medium text-texto-destaque hover:underline">
            Ver todas
          </Link>
        )}
      </div>
      {content()}
    </section>
  )
}
