import { useState, type ReactNode } from 'react'
import { EllipsisVertical } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Account } from '@/features/accounts/types'
import type { Category } from '@/features/categories/tree'
import { useReturnFocus } from '@/lib/use-return-focus'
import { dayMonth } from '@/lib/format'
import { useFormat } from '@/lib/useFormat'
import { useReverseTransaction } from './api'
import { TransactionFormDialog } from './TransactionFormDialog'
import { splitNote } from './note'
import { isInflow, type Transaction } from './types'

type Props = {
  transaction: Transaction
  accounts: Account[]
  categories: Category[]
  /** Em vez do formulário de edição, enquanto faltam as contas ou as categorias. */
  formFallback?: ReactNode
  /** Em texto quando há largura para a tabela completa; senão, num menu. */
  variant: 'text' | 'menu'
}

export function TransactionActions({
  transaction,
  accounts,
  categories,
  formFallback,
  variant,
}: Props) {
  const [dialog, setDialog] = useState<'edit' | 'reverse' | null>(null)
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()
  const reverse = useReverseTransaction()
  const name = transaction.description || 'transação sem descrição'
  const onOpenChange = (open: boolean) => !open && setDialog(null)
  const { money, locale } = useFormat()
  const account = accounts.find((a) => a.id === transaction.accountId)
  // o estorno é o movimento contrário: devolve uma despesa, tira uma receita
  const entering = transaction.type === 'EXPENSE' || transaction.type === 'TRANSFER_OUT'
  const after = account
    ? Number(account.balance) + (entering ? 1 : -1) * Number(transaction.amount)
    : null

  return (
    <>
      {variant === 'text' ? (
        <div className="flex gap-3">
          <Button
            variant="link"
            size="sm"
            className="px-0 text-texto-destaque"
            aria-label={`Editar: ${name}`}
            onClick={(event) => {
              opener.current = event.currentTarget
              setDialog('edit')
            }}
          >
            Editar
          </Button>
          <Button
            variant="link"
            size="sm"
            className="px-0 font-normal text-muted-foreground"
            aria-label={`Estornar: ${name}`}
            onClick={(event) => {
              opener.current = event.currentTarget
              setDialog('reverse')
            }}
          >
            Estornar
          </Button>
        </div>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button ref={opener} variant="ghost" size="icon-sm" aria-label={`Ações de ${name}`}>
              <EllipsisVertical aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setDialog('edit')}>Editar</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDialog('reverse')}>Estornar</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <TransactionFormDialog
        transaction={transaction}
        accounts={accounts}
        categories={categories}
        fallback={formFallback}
        open={dialog === 'edit'}
        onOpenChange={onOpenChange}
        onCloseAutoFocus={onCloseAutoFocus}
      />
      <AlertDialog open={dialog === 'reverse'} onOpenChange={onOpenChange}>
        <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>Estornar esta transação?</AlertDialogTitle>
            {/* "Café Avenida · 7 de março · − 4,60 €": qual é a transação (Figma "Estornar transação") */}
            <p className="text-sm font-medium wrap-anywhere">
              {splitNote(transaction.description)[0] || 'Sem descrição'} ·{' '}
              {dayMonth(transaction.date, locale)} · {isInflow(transaction.type) ? '+' : '−'}{' '}
              {money(transaction.amount, transaction.currency)}
            </p>
            <AlertDialogDescription>
              Criamos uma transação contrária, com a data de hoje. As duas ficam na lista, para o
              histórico estar sempre completo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {account && after !== null && (
            <dl className="divide-y rounded-lg bg-muted/60 px-4 text-sm">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Saldo da {account.name} agora</dt>
                <dd className="font-medium tabular-nums">
                  {money(account.balance, account.currency)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Depois do estorno</dt>
                <dd className="font-semibold tabular-nums">{money(after, account.currency)}</dd>
              </div>
            </dl>
          )}
          <p className="text-sm text-muted-foreground">
            Só podes estornar uma vez. Nenhuma das duas conta para orçamentos e relatórios.
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => reverse.mutate({ id: transaction.id, accountName: account?.name })}
            >
              Estornar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
