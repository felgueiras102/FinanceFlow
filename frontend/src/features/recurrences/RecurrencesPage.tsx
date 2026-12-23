import { useState } from 'react'
import { EmptyState, ErrorState, RefreshError, TableSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Notice } from '@/features/auth/Notice'
import { useFormat } from '@/lib/useFormat'
import { useIsMobile } from '@/hooks/use-mobile'
import { money, today as todayIn } from '@/lib/format'
import { useReturnFocus } from '@/lib/use-return-focus'
import { useRecurrenceRules } from './api'
import { next30Days } from './forecast'
import { RecurrencesList, RecurrencesTable } from './RecurrencesTable'
import { RuleFormDialog } from './RuleFormDialog'
import type { RecurrenceRule, RecurrenceStatus } from './types'

const NEW = 'Nova recorrência'

type Filter = 'ALL' | RecurrenceStatus

const FILTERS: { value: Filter; label: string; empty: string }[] = [
  { value: 'ALL', label: 'Todas', empty: '' },
  { value: 'ACTIVE', label: 'Ativas', empty: 'Não há recorrências ativas' },
  { value: 'PAUSED', label: 'Pausadas', empty: 'Não há recorrências pausadas' },
  { value: 'ENDED', label: 'Terminadas', empty: 'Não há recorrências terminadas' },
]

const isFilter = (value: string): value is Filter => FILTERS.some((f) => f.value === value)

export function RecurrencesPage() {
  const isMobile = useIsMobile()
  const { data: rules, isError, isFetching, refetch } = useRecurrenceRules()
  const [filter, setFilter] = useState<Filter>('ALL')
  const [open, setOpen] = useState(false)
  // sem regra, o diálogo cria uma nova; fica a anterior enquanto o diálogo se fecha
  const [editing, setEditing] = useState<RecurrenceRule>()
  const { opener: openerRef, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()

  const { locale, timeZone } = useFormat()
  const today = todayIn(timeZone)

  const forecast = (list: RecurrenceRule[]) => {
    const total = next30Days(list, today)
    return `${total > 0 ? '+ ' : ''}${money(total, locale, list[0].currency)}`
  }

  const openCreate = (event: { currentTarget: HTMLButtonElement }) => {
    openerRef.current = event.currentTarget
    setEditing(undefined)
    setOpen(true)
  }
  const openEdit = (rule: RecurrenceRule, button: HTMLButtonElement) => {
    openerRef.current = button
    setEditing(rule)
    setOpen(true)
  }
  const newButton = (variant?: 'outline') => (
    <Button className="max-md:w-full" variant={variant} onClick={openCreate}>
      {NEW}
    </Button>
  )

  function content() {
    if (!rules) {
      return isError && !isFetching ? (
        <ErrorState what="as recorrências" onRetry={() => void refetch()} />
      ) : (
        <TableSkeleton rows={6} />
      )
    }
    if (rules.length === 0) {
      return (
        <div className="rounded-xl bg-card px-4 ring-1 ring-foreground/10">
          <EmptyState
            title="Ainda não tens transações recorrentes"
            description="A renda, o salário ou as subscrições: cria-as uma vez e nós registamo-las por ti."
            action={newButton('outline')}
          />
        </div>
      )
    }
    const visible = filter === 'ALL' ? rules : rules.filter((r) => r.status === filter)
    if (visible.length === 0) {
      return (
        <div className="rounded-xl bg-card px-4 ring-1 ring-foreground/10">
          <EmptyState title={FILTERS.find((f) => f.value === filter)!.empty} />
        </div>
      )
    }
    const props = { rules: visible, locale, today, onEdit: openEdit }
    return isMobile ? <RecurrencesList {...props} /> : <RecurrencesTable {...props} />
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Recorrências</h1>
          <p className="text-sm text-muted-foreground">
            {rules?.length
              ? `${rules.length === 1 ? '1 regra' : `${rules.length} regras`} · próximos 30 dias: ${forecast(rules)}`
              : 'Transações que se repetem e são criadas por nós'}
          </p>
        </div>
        {newButton()}
      </header>
      <Notice tone="info" title="Geradas automaticamente todas as horas">
        Se a geração falhar, volta a tentar sem duplicar: há no máximo uma transação por regra e por
        data.
      </Notice>
      {rules && isError && !isFetching && <RefreshError onRetry={() => void refetch()} />}
      <Tabs value={filter} onValueChange={(v) => isFilter(v) && setFilter(v)} className="gap-4">
        <TabsList aria-label="Estado" className="h-9 group-data-horizontal/tabs:h-9">
          {FILTERS.map((f) => (
            <TabsTrigger
              key={f.value}
              value={f.value}
              className="px-3 data-active:bg-card dark:data-active:bg-card"
            >
              {f.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* uma só área para todos os separadores: o filtro muda o que está dentro */}
        <TabsContent value={filter}>{content()}</TabsContent>
      </Tabs>
      <RuleFormDialog
        rule={editing}
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </section>
  )
}
