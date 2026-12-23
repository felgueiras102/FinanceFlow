import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { dataFallback } from '@/components/data-fallback'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAccounts } from '@/features/accounts/api'
import { apiAmount } from '@/lib/amount-field'
import { today } from '@/lib/format'
import { useFormat } from '@/lib/useFormat'
import { useCreateTransfer, useUpdateTransfer, type TransferChanges } from './api'
import type { TransferValues } from './schema'
import { TransferForm } from './TransferForm'
import type { Transfer } from './types'

type Props = {
  /** Sem ela, cria uma transferência nova. */
  transfer?: Transfer
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: (event: Event) => void
}

export function TransferDialog({ transfer, open, onOpenChange, onCloseAutoFocus }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Sem descrição: cada campo tem a sua ajuda.
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
        className="p-6 sm:max-w-135"
      >
        <DialogHeader>
          <DialogTitle className="text-xl">
            {transfer ? 'Editar transferência' : 'Nova transferência'}
          </DialogTitle>
        </DialogHeader>
        {/* Só é montado com o diálogo aberto, por isso cada abertura começa com os valores iniciais. */}
        <TransferDialogBody transfer={transfer} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

type BodyProps = {
  transfer?: Transfer
  onDone: () => void
  typeSwitch?: ReactNode
}

/** O formulário com os dados de que precisa. Também é usado no diálogo "Nova transação". */
export function TransferDialogBody({ transfer, onDone, typeSwitch }: BodyProps) {
  const { locale, timeZone } = useFormat()
  // Com as arquivadas, para ao editar se verem os nomes das contas da transferência.
  const query = useAccounts(true)
  const accounts = query.data ?? []
  const save = useSaveTransfer(transfer)

  const fallback = dataFallback('as contas', query)
  if (fallback) {
    return (
      <div className="space-y-4">
        {typeSwitch}
        {fallback}
      </div>
    )
  }

  if (!transfer && accounts.filter((a) => !a.archived).length < 2) {
    return (
      <div className="space-y-4">
        {typeSwitch}
        <p className="text-muted-foreground">
          Uma transferência move dinheiro entre duas contas tuas, e precisas de pelo menos duas
          contas ativas.
        </p>
        <Button asChild>
          <Link to="/accounts" onClick={onDone}>
            Ir para as contas
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <TransferForm
      accounts={accounts}
      locale={locale}
      defaultDate={today(timeZone)}
      transfer={transfer}
      typeSwitch={typeSwitch}
      onSubmit={async (values) => {
        await save(values)
        onDone()
      }}
      onCancel={onDone}
    />
  )
}

function useSaveTransfer(transfer?: Transfer) {
  const { locale } = useFormat()
  const create = useCreateTransfer()
  const update = useUpdateTransfer()

  return async (values: TransferValues) => {
    const body = { ...values, amount: apiAmount(values.amount, locale) }
    if (!transfer) return void (await create.mutateAsync(body))

    const changes: TransferChanges = {}
    // "80" e "80.00" são o mesmo valor
    if (Number(body.amount) !== Number(transfer.amount)) changes.amount = body.amount
    if (body.date !== transfer.date) changes.date = body.date
    if (body.description !== transfer.description) changes.description = body.description
    if (Object.keys(changes).length > 0) {
      await update.mutateAsync({ id: transfer.id, changes })
    }
  }
}
