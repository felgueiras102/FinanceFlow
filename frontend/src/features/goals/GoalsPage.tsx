import { useRef, useState } from 'react'
import { Flag } from 'lucide-react'
import { dataFallback } from '@/components/data-fallback'
import { EmptyState, ErrorState, RefreshError } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'
import { Notice } from '@/features/auth/Notice'
import { useFormat } from '@/lib/useFormat'
import { fromCents, toCents } from '@/features/transfers/types'
import { money, today as todayIn } from '@/lib/format'
import { AllocationsTable } from './AllocationsTable'
import { useSavingsGoals } from './api'
import { ContributeDialog } from './ContributeDialog'
import { goalCount } from './format'
import { GoalCard } from './GoalCard'
import { GoalFormDialog } from './GoalFormDialog'
import type { SavingsGoal } from './types'

/** O diálogo aberto e o seu objetivo. Ao fechar, o objetivo fica, para o conteúdo não mudar. */
type DialogState = { open: 'form' | 'contribute' | null; goal?: SavingsGoal }

/** Ativos primeiro, depois os atingidos, cada grupo pela ordem da API (de criação). */
const activeFirst = (goals: SavingsGoal[]) => [
  ...goals.filter((g) => g.status !== 'ACHIEVED'),
  ...goals.filter((g) => g.status === 'ACHIEVED'),
]

export function GoalsPage() {
  const { locale, currency, timeZone } = useFormat()
  const today = todayIn(timeZone)

  const { data: goals, isError, isFetching, refetch } = useSavingsGoals()
  // com as arquivadas: o dinheiro reservado nelas continua nos objetivos, e conta no total
  const accountsQuery = useAccounts(true)
  const allAccounts = accountsQuery.data ?? []
  // só as ativas no disponível, no aviso (#48) e para contribuir
  const accounts = allAccounts.filter((a) => !a.archived)
  const accountsFallback = dataFallback('as contas', accountsQuery)
  const [dialog, setDialog] = useState<DialogState>({ open: null })

  // Ao fechar um diálogo, o foco volta ao botão que o abriu; depois de apagar, esse cartão já
  // não existe e o foco vai para "Novo objetivo" (ou para o botão do estado vazio).
  const opener = useRef<HTMLButtonElement | null>(null)
  const newButton = useRef<HTMLButtonElement>(null)
  const deleted = useRef(false)
  const onCloseAutoFocus = (event: Event) => {
    event.preventDefault()
    const gone = deleted.current || !opener.current?.isConnected
    const target = gone ? newButton.current : opener.current
    deleted.current = false
    target?.focus()
  }

  const open =
    (kind: 'form' | 'contribute', goal?: SavingsGoal) =>
    (event: { currentTarget: HTMLButtonElement }) => {
      opener.current = event.currentTarget
      setDialog({ open: kind, goal })
    }
  const close = (isOpen: boolean) => !isOpen && setDialog((d) => ({ ...d, open: null }))

  const hasGoals = !!goals?.length
  const reserved = fromCents(allAccounts.reduce((sum, a) => sum + toCents(a.allocated), 0))

  function content() {
    if (!goals) {
      return isError && !isFetching ? (
        <ErrorState what="os objetivos" onRetry={() => void refetch()} />
      ) : (
        <div role="status" className="space-y-4">
          <span className="sr-only">A carregar…</span>
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-44 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-32 rounded-xl" />
        </div>
      )
    }
    if (goals.length === 0) {
      return (
        <Card className="px-4">
          <EmptyState
            icon={Flag}
            title="Ainda não tens objetivos"
            description="Dá um nome, um valor e um prazo. Depois vais reservando dinheiro, sem o tirares da conta."
            action={
              <Button ref={newButton} onClick={open('form')}>
                Criar o primeiro objetivo
              </Button>
            }
          />
        </Card>
      )
    }
    return (
      <>
        <ul className="grid gap-4 md:grid-cols-2">
          {activeFirst(goals).map((goal) => (
            <li key={goal.id}>
              <GoalCard
                goal={goal}
                locale={locale}
                today={today}
                onEdit={open('form', goal)}
                onContribute={open('contribute', goal)}
              />
            </li>
          ))}
        </ul>
        {accountsFallback ?? <AllocationsTable accounts={accounts} locale={locale} />}
      </>
    )
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Objetivos</h1>
          <p className="text-sm text-muted-foreground">
            {hasGoals
              ? // sem as contas não se sabe quanto está reservado: um zero assustava
                goalCount(goals.length) +
                (accountsFallback
                  ? ''
                  : ` · ${money(reserved, locale, currency)} reservados nas tuas contas`)
              : 'Dinheiro reservado para o que queres fazer'}
          </p>
        </div>
        {/* Sem objetivos, o botão está no estado vazio. */}
        {hasGoals && (
          <div className="flex flex-wrap items-center gap-2 max-md:w-full">
            <Button ref={newButton} className="max-md:w-full" onClick={open('form')}>
              Novo objetivo
            </Button>
          </div>
        )}
      </header>
      {hasGoals && <OverAllocationNotice accounts={accounts} locale={locale} />}
      {goals && isError && !isFetching && <RefreshError onRetry={() => void refetch()} />}
      {content()}
      <GoalFormDialog
        goal={dialog.goal}
        locale={locale}
        currency={currency}
        open={dialog.open === 'form'}
        onOpenChange={close}
        onCloseAutoFocus={onCloseAutoFocus}
        onDeleted={() => {
          deleted.current = true
        }}
      />
      <ContributeDialog
        goal={dialog.goal}
        accounts={accounts}
        fallback={accountsFallback}
        locale={locale}
        today={today}
        open={dialog.open === 'contribute'}
        onOpenChange={close}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </section>
  )
}

/**
 * Aviso amarelo (nunca vermelho: a API aceita) quando uma conta tem mais reservado do que saldo.
 * Vem das contas, por isso continua à vista depois de fechar o diálogo "Contribuir".
 */
function OverAllocationNotice({ accounts, locale }: { accounts: Account[]; locale: string }) {
  const over = accounts.filter((a) => a.warning)
  if (over.length === 0) return null
  const fmt = (a: Account, value: string) => money(value, locale, a.currency)
  const sentences = over.map(
    (a) => `${a.name} tem ${fmt(a, a.allocated)} reservados, mas só ${fmt(a, a.balance)} de saldo.`,
  )
  return (
    <Notice tone="warning">
      {sentences.join(' ')} Podes continuar, mas convém ajustar as contribuições.
    </Notice>
  )
}
