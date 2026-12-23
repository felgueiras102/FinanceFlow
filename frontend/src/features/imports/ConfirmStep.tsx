import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Notice } from '@/features/auth/Notice'
import { money } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useConfirmImport } from './api'
import { dateRangePhrase } from './format'
import { confirmError, toAccount } from './messages'
import type { ImportBatch } from './types'

type Props = {
  batch: ImportBatch
  accountName: string
  currency: string
  locale: string
  onBack: () => void
  /** Volta à revisão, só com as linhas válidas: é entre elas que estão as sem categoria. */
  onReviewCategories: () => void
  onConfirmed: () => void
}

const transactions = (n: number) => (n === 1 ? '1 transação' : `${n} transações`)

/** Passo 4 (Figma "Confirmar"): os totais antes de gravar, numa só transação da base de dados. */
export function ConfirmStep({
  batch,
  accountName,
  currency,
  locale,
  onBack,
  onReviewCategories,
  onConfirmed,
}: Props) {
  const qc = useQueryClient()
  const confirm = useConfirmImport(batch.id)
  const [error, setError] = useState<string | null>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const { summary } = batch
  const count = summary.valid
  const left = summary.duplicate + summary.skipped
  const fmt = (value: string) => money(value.replace(/^[-+]/, ''), locale, currency)
  const net = Number(summary.net)

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  function submit() {
    setError(null)
    confirm.mutate(undefined, {
      onSuccess: onConfirmed,
      onError: (e) => {
        setError(confirmError(e, accountName))
        if (e.problem.status === 409) void qc.invalidateQueries({ queryKey: ['imports', batch.id] })
      },
    })
  }

  const range =
    summary.firstDate && summary.lastDate
      ? `, ${dateRangePhrase(summary.firstDate, summary.lastDate, locale)}`
      : ''

  return (
    <Card className="mx-auto w-full max-w-[40rem] gap-4 px-5 py-5">
      <div>
        <h2 className="font-heading text-lg font-semibold">Vais importar {transactions(count)}</h2>
        <p className="text-[0.8125rem] text-muted-foreground">
          Para {toAccount(accountName)}
          {range}.
        </p>
      </div>
      <dl className="divide-y border-t text-[0.8125rem] *:flex *:items-center *:justify-between *:gap-4 *:py-3">
        <div>
          <dt className="text-muted-foreground">Entradas</dt>
          <dd className="font-semibold text-sucesso-texto tabular-nums">
            +&nbsp;{fmt(summary.inflow)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Saídas</dt>
          <dd className="font-semibold text-erro-texto tabular-nums">
            −&nbsp;{fmt(summary.outflow)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Diferença no saldo</dt>
          <dd className="font-semibold tabular-nums">
            {net < 0 ? '−' : '+'}&nbsp;{fmt(summary.net)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Linhas duplicadas, ignoradas</dt>
          <dd className="font-semibold tabular-nums">{left}</dd>
        </div>
        {summary.invalid > 0 && (
          <div>
            <dt className="text-muted-foreground">Linhas com erro, que não entram</dt>
            <dd className="font-semibold tabular-nums">{summary.invalid}</dd>
          </div>
        )}
        {summary.uncategorized > 0 && (
          <div>
            <dt className="text-muted-foreground">
              {summary.uncategorized === 1
                ? '1 vai ficar sem categoria'
                : `${summary.uncategorized} vão ficar sem categoria`}
            </dt>
            <dd>
              <Button
                variant="link"
                className="h-auto p-0 text-[0.8125rem] text-texto-destaque"
                onClick={onReviewCategories}
              >
                Rever categorias
              </Button>
            </dd>
          </div>
        )}
      </dl>
      <Notice tone="info">Entram todas ao mesmo tempo. Se algo falhar, não entra nenhuma.</Notice>
      {error && (
        <div ref={errorRef} tabIndex={-1} className="rounded-lg outline-none">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <p role="status" className="sr-only">
        {confirm.isPending ? 'A importar…' : ''}
      </p>
      <div
        className={cn(
          'fixed inset-x-0 bottom-0 z-10 flex flex-col-reverse gap-2 border-t bg-background p-4 *:w-full',
          'md:static md:flex-row md:justify-end md:border-0 md:bg-transparent md:p-0 md:*:w-auto',
        )}
      >
        <Button variant="outline" onClick={onBack} disabled={confirm.isPending}>
          Voltar
        </Button>
        <Button onClick={submit} disabled={confirm.isPending || count === 0}>
          {confirm.isPending ? 'A importar…' : `Importar ${transactions(count)}`}
        </Button>
      </div>
    </Card>
  )
}
