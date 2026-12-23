import { Landmark } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { EmptyState, ErrorState, RefreshError } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useFormat } from '@/lib/useFormat'
import { RecentTransfers } from '@/features/transfers/RecentTransfers'
import { TransferDialog } from '@/features/transfers/TransferDialog'
import { fromCents, toCents } from '@/features/transfers/types'
import { money, today as todayIn } from '@/lib/format'
import { useReturnFocus } from '@/lib/use-return-focus'
import { AccountCard } from './AccountCard'
import { BalanceByAccount } from './BalanceByAccount'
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
  const [params, setParams] = useSearchParams()
  // "?new=1" (o "Criar conta" do painel de uma conta nova) abre logo o diálogo
  const [dialog, setDialog] = useState<'account' | 'transfer' | null>(() =>
    params.has('new') ? 'account' : null,
  )
  useEffect(() => {
    // tira-o do endereço: recarregar a página não volta a abrir o diálogo
    if (params.has('new')) setParams({}, { replace: true })
  }, [params, setParams])
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()
  // Pede sempre as arquivadas: o resumo conta-as mesmo quando estão escondidas.
  const { data: accounts, isError, isFetching, refetch } = useAccounts(true)
  const { locale, timeZone } = useFormat()
  const onOpenChange = (open: boolean) => !open && setDialog(null)

  const open = (next: 'account' | 'transfer') => (event: { currentTarget: HTMLButtonElement }) => {
    opener.current = event.currentTarget
    setDialog(next)
  }
  const newAccountButton = (
    <Button className="max-md:w-full" onClick={open('account')}>
      Nova conta
    </Button>
  )

  function content() {
    if (!accounts) {
      return isError && !isFetching ? (
        <ErrorState what="as contas" onRetry={() => void refetch()} />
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
        <Card className="px-4">
          <EmptyState
            icon={Landmark}
            title={accounts.length === 0 ? 'Ainda não tens contas' : 'Não tens contas ativas'}
            description={
              accounts.length === 0
                ? 'Junta a conta à ordem, a poupança e os cartões. O saldo de abertura é o ponto de partida.'
                : 'As tuas contas estão todas arquivadas. Liga "Mostrar arquivadas" para as veres.'
            }
            action={newAccountButton}
          />
        </Card>
      )
    }
    return (
      <div className={GRID}>
        <ul className="contents">
          {visible.map((account) => (
            // com a etiqueta "Arquivada", uma só coluna não chega para o nome
            <li key={account.id} className={account.archived ? 'sm:col-span-2' : undefined}>
              <AccountCard account={account} locale={locale} today={todayIn(timeZone)} />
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
            <p className="text-sm text-muted-foreground">
              {summary(accounts)} · património líquido{' '}
              <span className="tabular-nums">
                {money(total ?? 0, locale, accounts[0].currency)}
              </span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">As tuas contas, poupanças e cartões</p>
          )}
        </div>
        {!!accounts?.length && (
          <div className="flex flex-wrap items-center gap-4 max-md:w-full">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={showArchived} onCheckedChange={setShowArchived} />
              Mostrar arquivadas
            </label>
            <Button className="max-md:w-full" variant="outline" onClick={open('transfer')}>
              Transferir entre contas
            </Button>
            {/* Sem contas à vista, o botão está no estado vazio. */}
            {accounts.some((account) => showArchived || !account.archived) && newAccountButton}
          </div>
        )}
      </header>
      {accounts && isError && !isFetching && <RefreshError onRetry={() => void refetch()} />}
      {content()}
      {!!accounts?.length && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <BalanceByAccount accounts={accounts} locale={locale} />
          <RecentTransfers accounts={accounts} locale={locale} timezone={timeZone} />
        </div>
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
