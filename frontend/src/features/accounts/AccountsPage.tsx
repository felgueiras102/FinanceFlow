import { useState } from 'react'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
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
  // Pede sempre as arquivadas: o resumo conta-as mesmo quando estão escondidas.
  const { data: accounts, isError, isFetching, refetch } = useAccounts(true)

  const newAccountButton = <Button onClick={() => setCreating(true)}>Nova conta</Button>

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
      <ul className={GRID}>
        {visible.map((account) => (
          // com a etiqueta "Arquivada", uma coluna em quatro não chega para o nome
          <li key={account.id} className={account.archived ? 'xl:col-span-2' : undefined}>
            <AccountCard account={account} />
          </li>
        ))}
      </ul>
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
      <AccountFormDialog open={creating} onOpenChange={setCreating} />
    </section>
  )
}
