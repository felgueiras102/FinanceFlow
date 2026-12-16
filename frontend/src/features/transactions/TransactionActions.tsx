import { useState } from 'react'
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
import { useReverseTransaction } from './api'
import { TransactionFormDialog } from './TransactionFormDialog'
import type { Transaction } from './types'

type Props = {
  transaction: Transaction
  accounts: Account[]
  categories: Category[]
  /** Em texto quando há largura para a tabela completa; senão, num menu. */
  variant: 'text' | 'menu'
}

export function TransactionActions({ transaction, accounts, categories, variant }: Props) {
  const [dialog, setDialog] = useState<'edit' | 'reverse' | null>(null)
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()
  const reverse = useReverseTransaction()
  const name = transaction.description || 'transação sem descrição'
  const onOpenChange = (open: boolean) => !open && setDialog(null)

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
        open={dialog === 'edit'}
        onOpenChange={onOpenChange}
        onCloseAutoFocus={onCloseAutoFocus}
      />
      <AlertDialog open={dialog === 'reverse'} onOpenChange={onOpenChange}>
        <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>Estornar esta transação?</AlertDialogTitle>
            <AlertDialogDescription>
              É criada uma transação de sentido contrário com o mesmo valor; a original fica marcada
              como estornada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => reverse.mutate(transaction.id)}>
              Estornar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
