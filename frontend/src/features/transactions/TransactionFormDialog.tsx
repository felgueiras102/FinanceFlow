import { useState } from 'react'
import { Link } from 'react-router'
import { SegmentedRadio } from '@/components/SegmentedRadio'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiAmount } from '@/features/accounts/schema'
import type { Account } from '@/features/accounts/types'
import { useSession } from '@/features/auth/useSession'
import type { Category } from '@/features/categories/tree'
import { TransferDialogBody } from '@/features/transfers/TransferDialog'
import { today } from '@/lib/format'
import { useCreateTransaction, useUpdateTransaction, type TransactionChanges } from './api'
import type { TransactionValues } from './schema'
import { ENTRY_OPTIONS, type EntryType } from './entry'
import { TransactionForm } from './TransactionForm'
import type { Transaction } from './types'

type Props = {
  /** Sem ela, cria uma transação nova. */
  transaction?: Transaction
  accounts: Account[]
  categories: Category[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
}

export function TransactionFormDialog({
  transaction,
  accounts,
  categories,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: Props) {
  const { data: me } = useSession()
  const create = useCreateTransaction()
  const update = useUpdateTransaction()
  // Ao criar, o tipo "Transferência" troca para o formulário das transferências.
  const [entry, setEntry] = useState<EntryType>('EXPENSE')
  const changeOpen = (next: boolean) => {
    if (!next) setEntry('EXPENSE') // cada abertura começa numa despesa
    onOpenChange(next)
  }
  const close = () => changeOpen(false)

  const defaultValues: Partial<TransactionValues> = transaction
    ? {
        type: transaction.type === 'INCOME' ? 'INCOME' : 'EXPENSE',
        accountId: transaction.accountId,
        categoryId: transaction.categoryId ?? '',
        amount: transaction.amount.replace('.', ','),
        date: transaction.date,
        description: transaction.description,
      }
    : { date: today(me?.timezone), ...(entry !== 'TRANSFER' && { type: entry }) }

  async function save(values: TransactionValues) {
    const body = { ...values, amount: toApiAmount(values.amount) }
    if (transaction) {
      const changes: TransactionChanges = {}
      for (const field of ['amount', 'date', 'categoryId', 'description'] as const) {
        if (body[field] !== transaction[field]) changes[field] = body[field]
      }
      if (Object.keys(changes).length > 0) {
        await update.mutateAsync({ id: transaction.id, changes })
      }
    } else {
      await create.mutateAsync(body)
    }
    close()
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        // Sem descrição: cada campo tem a sua ajuda.
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:max-w-135"
      >
        <DialogHeader>
          <DialogTitle className="text-xl">
            {transaction ? 'Editar transação' : 'Nova transação'}
          </DialogTitle>
        </DialogHeader>
        {!transaction && entry === 'TRANSFER' ? (
          <TransferDialogBody
            onDone={close}
            typeSwitch={
              <SegmentedRadio<EntryType>
                label="Tipo"
                options={ENTRY_OPTIONS}
                value="TRANSFER"
                onValueChange={setEntry}
              />
            }
          />
        ) : transaction || accounts.some((a) => !a.archived) ? (
          <TransactionForm
            // um formulário novo ao voltar da transferência, já com o tipo escolhido
            key={entry}
            accounts={accounts}
            categories={categories}
            defaultValues={defaultValues}
            editing={!!transaction}
            onSubmit={save}
            onCancel={close}
            onPickTransfer={transaction ? undefined : () => setEntry('TRANSFER')}
          />
        ) : (
          <div className="space-y-4">
            <p className="text-muted-foreground">
              Cada transação pertence a uma conta, e ainda não tens nenhuma ativa.
            </p>
            <Button asChild>
              <Link to="/accounts">Ir para as contas</Link>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
