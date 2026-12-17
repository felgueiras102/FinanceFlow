import { Link } from 'react-router'
import { ErrorState, TableSkeleton } from '@/components/states'
import type { Account } from '@/features/accounts/types'
import { today } from '@/lib/format'
import { useTransfers } from './api'
import { TransfersList } from './TransfersTable'

type Props = { accounts: Account[]; locale: string; timezone?: string }

/** As 3 últimas transferências, por baixo dos cartões das contas. */
export function RecentTransfers({ accounts, locale, timezone }: Props) {
  const { data, isError, isFetching, refetch } = useTransfers(1, 3)

  function content() {
    if (!data) {
      return isError && !isFetching ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : (
        <TableSkeleton rows={3} />
      )
    }
    if (data.items.length === 0) {
      return <p className="text-sm text-muted-foreground">Ainda não fizeste transferências.</p>
    }
    return (
      <TransfersList
        transfers={data.items}
        accounts={accounts}
        locale={locale}
        today={today(timezone)}
        readOnly
      />
    )
  }

  return (
    <section aria-labelledby="recent-transfers" className="space-y-3">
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
