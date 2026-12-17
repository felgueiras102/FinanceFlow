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
import { useReturnFocus } from '@/lib/use-return-focus'
import { useReverseTransfer } from './api'
import { TransferDialog } from './TransferDialog'
import type { Transfer } from './types'

type Props = {
  transfer: Transfer
  /** Para os nomes acessíveis dos botões: "Editar: Conta à ordem → Poupança". */
  label: string
  /** Em texto quando há largura para a tabela completa; senão, num menu. */
  variant: 'text' | 'menu'
}

export function TransferActions({ transfer, label, variant }: Props) {
  const [dialog, setDialog] = useState<'edit' | 'reverse' | null>(null)
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()
  const reverse = useReverseTransfer()
  const onOpenChange = (open: boolean) => !open && setDialog(null)

  return (
    <>
      {variant === 'text' ? (
        <div className="flex gap-3">
          <Button
            variant="link"
            size="sm"
            className="px-0 text-texto-destaque"
            aria-label={`Editar: ${label}`}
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
            aria-label={`Estornar: ${label}`}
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
            <Button ref={opener} variant="ghost" size="icon-sm" aria-label={`Ações de ${label}`}>
              <EllipsisVertical aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setDialog('edit')}>Editar</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDialog('reverse')}>Estornar</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <TransferDialog
        transfer={transfer}
        open={dialog === 'edit'}
        onOpenChange={onOpenChange}
        onCloseAutoFocus={onCloseAutoFocus}
      />
      <AlertDialog open={dialog === 'reverse'} onOpenChange={onOpenChange}>
        <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>Estornar esta transferência?</AlertDialogTitle>
            <AlertDialogDescription>
              É criada uma transferência de sentido contrário e os saldos das duas contas voltam ao
              valor anterior.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => reverse.mutate(transfer.id)}>
              Estornar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
