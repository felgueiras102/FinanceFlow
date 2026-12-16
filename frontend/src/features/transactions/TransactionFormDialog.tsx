import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiAmount } from '@/features/accounts/schema'
import type { Account } from '@/features/accounts/types'
import { useSession } from '@/features/auth/useSession'
import type { Category } from '@/features/categories/tree'
import { today } from '@/lib/format'
import { useCreateTransaction, useUpdateTransaction, type TransactionChanges } from './api'
import type { TransactionValues } from './schema'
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
  const close = () => onOpenChange(false)

  const defaultValues: Partial<TransactionValues> = transaction
    ? {
        type: transaction.type === 'INCOME' ? 'INCOME' : 'EXPENSE',
        accountId: transaction.accountId,
        categoryId: transaction.categoryId ?? '',
        amount: transaction.amount.replace('.', ','),
        date: transaction.date,
        description: transaction.description,
      }
    : { date: today(me?.timezone) }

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
    <Dialog open={open} onOpenChange={onOpenChange}>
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
        {transaction || accounts.some((a) => !a.archived) ? (
          <TransactionForm
            accounts={accounts}
            categories={categories}
            defaultValues={defaultValues}
            editing={!!transaction}
            onSubmit={save}
            onCancel={close}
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
