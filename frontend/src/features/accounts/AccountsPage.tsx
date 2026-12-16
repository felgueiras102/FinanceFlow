import { useState } from 'react'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useReturnFocus } from '@/lib/use-return-focus'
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

export function AccountsPage() {
  const [showArchived, setShowArchived] = useState(false)
  const [creating, setCreating] = useState(false)
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()
  // Pede sempre as arquivadas: o resumo conta-as mesmo quando estão escondidas.
  const { data: accounts, isError, isFetching, refetch } = useAccounts(true)

  const newAccountButton = (
    <Button ref={opener} onClick={() => setCreating(true)}>
      Nova conta
    </Button>
  )

  function content() {
    if (!accounts) {
      return isError && !isFetching ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : (
        <div role="status" className={GRID}>
          <span className="sr-only">A carregar…</span>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-17 rounded-xl" />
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
              <AccountCard account={account} />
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

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Contas</h1>
          {!!accounts?.length && (
            <p className="text-sm text-muted-foreground">{summary(accounts)}</p>
          )}
        </div>
        {!!accounts?.length && (
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={showArchived} onCheckedChange={setShowArchived} />
              Mostrar arquivadas
            </label>
            {/* Sem contas à vista, o botão está no estado vazio. */}
            {accounts.some((account) => showArchived || !account.archived) && newAccountButton}
          </div>
        )}
      </header>
      {content()}
      <AccountFormDialog
        open={creating}
        onOpenChange={setCreating}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </section>
  )
}
