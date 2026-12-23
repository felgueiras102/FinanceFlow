import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAccounts } from '@/features/accounts/api'
import { useSession } from '@/features/auth/useSession'
import { useFormat } from '@/lib/useFormat'
import { useImport, type RowsParams } from './api'
import { ConfirmStep } from './ConfirmStep'
import { DiscardImportDialog } from './DiscardImportDialog'
import { DoneStep } from './DoneStep'
import { EmailRequired } from './EmailRequired'
import { MappingStep } from './MappingStep'
import { ReviewStep } from './ReviewStep'
import { isUuid } from '@/lib/search-params'
import { rowsParamsOf, STEP_OF, viewOf } from './steps'
import { UploadStep } from './UploadStep'
import { WizardShell } from './WizardShell'

/**
 * O assistente de importação (#59). `/imports/new` é o passo 1; em `/imports/:id` o passo vem do
 * estado do lote, por isso recarregar a página continua no mesmo sítio.
 */
export function ImportWizard() {
  const { id } = useParams()
  if (!id) return <NewImport />
  // só um UUID é pedido à API; o resto é um link errado
  return isUuid(id) ? <ImportBatchWizard key={id} id={id} /> : <ImportNotFound />
}

function ImportNotFound() {
  return (
    <WizardShell subtitle="Traz os movimentos do banco sem os escreveres à mão">
      <Card className="px-6">
        <EmptyState
          title="Não encontrámos esta importação"
          description="Pode ter sido apagada, ou o link não está completo."
          action={
            <Button variant="outline" asChild>
              <Link to="/imports">Ver as importações</Link>
            </Button>
          }
        />
      </Card>
    </WizardShell>
  )
}

/** Passo 1. Sem o email confirmado, a API recusa o ficheiro (403): explica-se antes. */
function NewImport() {
  const { data: me } = useSession()
  const [forbidden, setForbidden] = useState(false)

  if (me && (!me.emailVerified || forbidden)) {
    return (
      <WizardShell subtitle="Traz os movimentos do banco sem os escreveres à mão">
        <EmailRequired onVerified={() => setForbidden(false)} />
      </WizardShell>
    )
  }
  return (
    <WizardShell step={0}>
      <UploadStep onForbidden={() => setForbidden(true)} />
    </WizardShell>
  )
}

function ImportBatchWizard({ id }: { id: string }) {
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const { locale, currency: baseCurrency } = useFormat()
  const params = rowsParamsOf(search)
  const { data: batch, error, isFetching, isPlaceholderData, refetch } = useImport(id, params)
  const accounts = useAccounts(true)
  const qc = useQueryClient()
  const [discarding, setDiscarding] = useState(false)

  /** Descartada: volta ao histórico, e o lote sai da cache para "Recuar" não o mostrar. */
  const leave = () => {
    void navigate('/imports', { replace: true })
    qc.removeQueries({ queryKey: ['imports', id] })
  }

  if (!batch) {
    if (error?.problem.status === 404) return <ImportNotFound />
    return (
      <WizardShell>
        {error && !isFetching ? (
          <ErrorState what="a importação" onRetry={() => void refetch()} />
        ) : (
          <TableSkeleton rows={6} />
        )}
      </WizardShell>
    )
  }

  const view = viewOf(batch.status, search.get('step'))
  const account = accounts.data?.find((a) => a.id === batch.accountId)
  const accountName = account?.name ?? 'conta'
  const currency = account?.currency ?? baseCurrency
  const base = `/imports/${id}`

  /** Muda o passo (e os filtros da revisão) no endereço. */
  const go = (step?: 'mapping' | 'confirm', rows?: RowsParams) => {
    const next = new URLSearchParams()
    if (step) next.set('step', step)
    if (rows?.status) next.set('status', rows.status)
    if (rows && rows.page > 1) next.set('page', String(rows.page))
    setSearch(next)
  }

  function content() {
    switch (view) {
      case 'mapping':
        return (
          <MappingStep
            batch={batch!}
            // ainda sem linhas, voltar é escolher outro ficheiro; este expira sozinho
            onBack={() =>
              batch!.status === 'UPLOADED' ? void navigate('/imports/new') : go(undefined)
            }
            onDone={() => go(undefined)}
          />
        )
      case 'review':
        return (
          <ReviewStep
            batch={batch!}
            params={params}
            onParamsChange={(rows) => go(undefined, rows)}
            currency={currency}
            locale={locale}
            loading={isPlaceholderData}
            onBack={() => go('mapping')}
            onContinue={() => go('confirm')}
            onDiscard={() => setDiscarding(true)}
          />
        )
      case 'confirm':
        return (
          <ConfirmStep
            batch={batch!}
            accountName={accountName}
            currency={currency}
            locale={locale}
            onBack={() => go(undefined)}
            // a API não filtra por "sem categoria": as válidas são as que ainda a podem ter
            onReviewCategories={() => go(undefined, { page: 1, status: 'VALID' })}
            onConfirmed={() => void navigate(base, { replace: true })}
          />
        )
      case 'done':
        return <DoneStep batch={batch!} accountName={accountName} />
      case 'expired':
        return (
          <Card className="px-6">
            <EmptyState
              title="Esta importação expirou"
              description="O que não é confirmado em 24 horas expira, e o ficheiro é apagado. Nada foi importado."
              action={
                <Button variant="outline" asChild>
                  <Link to="/imports/new">Importar outro ficheiro</Link>
                </Button>
              }
            />
          </Card>
        )
    }
  }

  return (
    <WizardShell
      step={STEP_OF[view]}
      filename={batch.filename}
      title={view === 'done' ? 'Importação concluída' : undefined}
    >
      {content()}
      <DiscardImportDialog
        id={discarding ? id : null}
        onOpenChange={setDiscarding}
        onDiscarded={leave}
      />
    </WizardShell>
  )
}
