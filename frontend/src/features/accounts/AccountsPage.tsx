import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useSession } from '@/features/auth/useSession'
import { RecentTransfers } from '@/features/transfers/RecentTransfers'
import { TransferDialog } from '@/features/transfers/TransferDialog'
import { fromCents, toCents } from '@/features/transfers/types'
import { money } from '@/lib/format'
import { useReturnFocus } from '@/lib/use-return-focus'
import { cn } from '@/lib/utils'
import { AccountCard } from './AccountCard'
import { AccountFormDialog } from './AccountFormDialog'
import { useAccounts } from './api'
import type { Account } from './types'

const GRID = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-4'

function summary(accounts: Account[]) {
  const archived = accounts.filter((account) => account.archived).length
  const active = accounts.length - archived
  const text = `${active} ${active === 1 ? 'conta ativa' : 'contas ativas'}`
  return archived === 0
    ? text
    : `${text} e ${archived} ${archived === 1 ? 'arquivada' : 'arquivadas'}`
}

/** Soma de todos os saldos, em cêntimos inteiros. Todas as contas estão na moeda base. */
const netWorth = (accounts: Account[]) =>
  fromCents(accounts.reduce((sum, account) => sum + toCents(account.balance), 0))

export function AccountsPage() {
  const [showArchived, setShowArchived] = useState(false)
  const [dialog, setDialog] = useState<'account' | 'transfer' | null>(null)
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()
  // Pede sempre as arquivadas: o resumo conta-as mesmo quando estão escondidas.
  const { data: accounts, isError, isFetching, refetch } = useAccounts(true)
  const { data: me } = useSession()
  const locale = me?.locale ?? 'pt-PT'
  const onOpenChange = (open: boolean) => !open && setDialog(null)

  const open = (next: 'account' | 'transfer') => (event: { currentTarget: HTMLButtonElement }) => {
    opener.current = event.currentTarget
    setDialog(next)
  }
  const newAccountButton = <Button onClick={open('account')}>Nova conta</Button>

  function content() {
    if (!accounts) {
      return isError && !isFetching ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : (
        <div role="status" className={GRID}>
          <span className="sr-only">A carregar…</span>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      )
    }
    const visible = accounts
      .filter((account) => showArchived || !account.archived)
      .sort((a, b) => Number(a.archived) - Number(b.archived))
    if (visible.length === 0) {
      return (
        <EmptyState
          title={accounts.length === 0 ? 'Ainda não tens contas' : 'Não tens contas ativas'}
          action={newAccountButton}
        />
      )
    }
    return (
      <div className={GRID}>
        <ul className="contents">
          {visible.map((account) => (
            // com a etiqueta "Arquivada", uma só coluna não chega para o nome
            <li key={account.id} className={account.archived ? 'sm:col-span-2' : undefined}>
              <AccountCard account={account} locale={locale} />
            </li>
          ))}
        </ul>
        {visible.some((account) => account.archived) && (
          <div className="space-y-1 self-center text-xs sm:col-span-2 xl:px-2">
            <h2 className="font-sans text-sm font-semibold">O que muda numa conta arquivada</h2>
            <p className="max-w-sm text-muted-foreground">
              Não recebe novas transações nem aparece nos formulários. As transações antigas
              continuam na lista e nos relatórios.
            </p>
          </div>
        )}
      </div>
    )
  }

  const total = accounts?.length ? netWorth(accounts) : undefined

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Contas</h1>
          {accounts?.length ? (
            <>
              <p className="text-sm text-muted-foreground">{summary(accounts)}</p>
              <p className="text-sm text-muted-foreground">
                Património líquido{' '}
                <span
                  className={cn(
                    'font-semibold text-foreground tabular-nums',
                    total !== undefined && total < 0 && 'text-erro-texto',
                  )}
                >
                  {money(total ?? 0, locale, accounts[0].currency)}
                </span>
              </p>
            </>
          ) : null}
        </div>
        {!!accounts?.length && (
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={showArchived} onCheckedChange={setShowArchived} />
              Mostrar arquivadas
            </label>
            <Button variant="outline" onClick={open('transfer')}>
              <ArrowLeftRight aria-hidden="true" />
              Transferir entre contas
            </Button>
            {/* Sem contas à vista, o botão está no estado vazio. */}
            {accounts.some((account) => showArchived || !account.archived) && newAccountButton}
          </div>
        )}
      </header>
      {content()}
      {!!accounts?.length && (
        <RecentTransfers accounts={accounts} locale={locale} timezone={me?.timezone} />
      )}
      <AccountFormDialog
        open={dialog === 'account'}
        onOpenChange={onOpenChange}
        onCloseAutoFocus={onCloseAutoFocus}
      />
      <TransferDialog
        open={dialog === 'transfer'}
        onOpenChange={onOpenChange}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </section>
  )
}
