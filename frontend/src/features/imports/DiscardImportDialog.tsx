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
import { ApiError } from '@/lib/api'
import { useDiscardImport } from './api'

type Props = {
  /** O lote a descartar; sem lote, o diálogo está fechado. */
  id: string | null
  onOpenChange: (open: boolean) => void
  /** Depois de a API apagar o lote (ou de responder que ele já não existe). */
  onDiscarded?: () => void
}

/**
 * Confirma "Descartar" numa importação por confirmar. A API apaga o lote, as linhas lidas e o
 * ficheiro; nada tinha sido gravado nas contas.
 */
export function DiscardImportDialog({ id, onOpenChange, onDiscarded }: Props) {
  const discard = useDiscardImport()
  return (
    <AlertDialog open={id !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent className="gap-4 p-6 sm:max-w-sm">
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle className="text-xl font-semibold">
            Descartar esta importação?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-left">
            As linhas lidas do ficheiro deixam de estar disponíveis. Nada foi registado nas contas.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={discard.isPending}
            onClick={() =>
              id &&
              discard.mutate(id, {
                onSuccess: onDiscarded,
                // já não existe: para quem está a vê-la, é como se tivesse sido descartada
                onError: (e) => {
                  if (e instanceof ApiError && e.problem.status === 404) onDiscarded?.()
                },
              })
            }
          >
            Descartar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
