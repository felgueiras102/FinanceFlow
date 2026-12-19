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
import { Notice } from '@/features/auth/Notice'
import { money } from '@/lib/format'
import { useCancelGoal } from './api'
import type { SavingsGoal } from './types'

type Props = {
  goal: SavingsGoal
  locale: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Depois de a API confirmar. */
  onDeleted: () => void
}

/**
 * Confirma "Apagar objetivo". A API cancela-o (DELETE): o histórico fica guardado, mas o objetivo
 * sai desta página e as reservas deixam de contar no disponível das contas.
 */
export function DeleteGoalDialog({ goal, locale, open, onOpenChange, onDeleted }: Props) {
  const cancel = useCancelGoal()
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="gap-4 p-6 sm:max-w-sm">
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle className="text-xl font-semibold wrap-anywhere">
            Apagar "{goal.name}"?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-left">
            Os {money(goal.contributed, locale, goal.currency)} reservados voltam a ficar
            disponíveis nas tuas contas. Nenhuma transação é apagada.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Notice tone="error">
          O objetivo e as contribuições deixam de aparecer nesta página. Não é possível desfazer na
          aplicação.
        </Notice>
        <AlertDialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate(goal.id, { onSuccess: onDeleted })}
          >
            Apagar objetivo
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
