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
import { shortDate, today as todayIn } from '@/lib/format'
import { useFormat } from '@/lib/useFormat'
import { describeRule, signedRuleAmount } from './describeRule'
import { previewOccurrences } from './previewOccurrences'
import type { RecurrenceRule } from './types'

type Props = {
  rule: RecurrenceRule
  action: 'pause' | 'resume' | null
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  onCloseAutoFocus?: (event: Event) => void
}

/** Pausar e Retomar pedem confirmação (Figma "Pausar recorrência" e "Retomar recorrência"). */
export function RuleConfirmDialog({
  rule,
  action,
  onOpenChange,
  onConfirm,
  onCloseAutoFocus,
}: Props) {
  const { locale, timeZone } = useFormat()
  const today = todayIn(timeZone)
  const name = rule.description || 'recorrência sem descrição'
  // como a API: retoma na primeira data a partir de hoje, sem recuperar as da pausa
  const next = action === 'resume' ? previewOccurrences(rule, 1, today)[0] : undefined
  const label = action === 'resume' ? 'Retomar' : 'Pausar'

  return (
    <AlertDialog open={action !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">
            {label} "{name}"?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {describeRule(rule).replace(' · ', ', ')} · {signedRuleAmount(rule, locale)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {next && (
          <dl className="flex justify-between gap-4 rounded-lg bg-muted/60 px-4 py-2.5 text-sm">
            <dt className="text-muted-foreground">Próxima transação</dt>
            <dd className="font-medium">
              {shortDate(next, locale, next.slice(0, 4) !== today.slice(0, 4))}
            </dd>
          </dl>
        )}
        <p className="text-sm text-muted-foreground">
          {action === 'resume'
            ? 'Não criamos as transações do tempo em que esteve em pausa.'
            : 'Deixamos de criar transações a partir de agora. As que já existem ficam como estão.'}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{label}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
