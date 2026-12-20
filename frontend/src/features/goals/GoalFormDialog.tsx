import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Notice } from '@/features/auth/Notice'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { toCents } from '@/features/transfers/types'
import { amountExample, amountInput, currencySymbol, money } from '@/lib/format'
import { isGoalClosed, useCreateGoal, useUpdateGoal } from './api'
import { DeleteGoalDialog } from './DeleteGoalDialog'
import { amountCents, goalSchema, toChanges, toCreateBody, type GoalValues } from './schema'
import type { SavingsGoal } from './types'

type Props = {
  /** Sem ele, cria um objetivo novo. */
  goal?: SavingsGoal
  locale: string
  /** A moeda base do utilizador: a dos objetivos novos. */
  currency: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: (event: Event) => void
  /** Depois de apagar: o cartão que abriu o diálogo já não existe. */
  onDeleted?: () => void
}

export function GoalFormDialog({ open, onOpenChange, onCloseAutoFocus, ...props }: Props) {
  const { goal, locale } = props
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="p-6 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">
            {goal ? 'Editar objetivo' : 'Novo objetivo'}
          </DialogTitle>
          {goal ? (
            <DialogDescription className="wrap-anywhere">
              {goal.name} · {money(goal.contributed, locale, goal.currency)} reservados
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">
              Dá um nome, um valor e, se quiseres, um prazo.
            </DialogDescription>
          )}
        </DialogHeader>
        {/* Só é montado com o diálogo aberto, por isso cada abertura começa com os valores iniciais. */}
        <GoalForm {...props} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

type FormProps = Omit<Props, 'open' | 'onOpenChange' | 'onCloseAutoFocus'> & {
  onDone: () => void
}

function GoalForm({ goal, locale, currency, onDone, onDeleted }: FormProps) {
  const create = useCreateGoal()
  const update = useUpdateGoal()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const form = useForm<GoalValues>({
    resolver: zodResolver(goalSchema(locale)),
    defaultValues: {
      name: goal?.name ?? '',
      targetAmount: goal ? amountInput(goal.targetAmount, locale) : '',
      targetDate: goal?.targetDate ?? '',
    },
  })
  const target = useWatch({ control: form.control, name: 'targetAmount' })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (!goal) {
        await create.mutateAsync(toCreateBody(values, locale))
      } else {
        const changes = toChanges(goal, values, locale)
        if (Object.keys(changes).length > 0) await update.mutateAsync({ id: goal.id, changes })
      }
      onDone()
    } catch (e) {
      if (isGoalClosed(e)) {
        form.setError('root', { message: 'Este objetivo já foi apagado e não pode ser alterado.' })
      } else {
        applyApiErrors(form, e)
      }
    }
  })

  const { errors, isSubmitting } = form.formState

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {errors.root && <Notice tone="error">{errors.root.message}</Notice>}
      <TextField form={form} name="name" label="Nome" autoComplete="off" maxLength={100} />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          form={form}
          name="targetAmount"
          label="Quanto queres juntar"
          inputMode="decimal"
          autoComplete="off"
          placeholder={amountExample(0, locale)}
          suffix={currencySymbol(goal?.currency ?? currency, locale)}
          help={goal ? progressHelp(goal, target, locale) : undefined}
        />
        <TextField form={form} name="targetDate" label="Até quando" type="date" />
      </div>
      {!goal && (
        <p className="text-xs text-muted-foreground">
          Depois vais reservando dinheiro das tuas contas.
        </p>
      )}
      <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        {goal && (
          <>
            <Button
              type="button"
              variant="ghost"
              className="mr-auto bg-erro-fundo text-erro-texto hover:bg-erro-fundo/80 hover:text-erro-texto"
              onClick={() => setConfirmDelete(true)}
            >
              Apagar
            </Button>
            <DeleteGoalDialog
              goal={goal}
              locale={locale}
              open={confirmDelete}
              onOpenChange={setConfirmDelete}
              onDeleted={() => {
                onDeleted?.()
                onDone()
              }}
            />
          </>
        )}
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isSubmitting}>
          {goal ? 'Guardar' : 'Criar objetivo'}
        </Button>
      </DialogFooter>
    </form>
  )
}

/**
 * "Passas a ter 50 %." com o alvo que está no campo. Arredonda para baixo, como a API, para não
 * prometer 100 % antes de o objetivo estar atingido.
 */
function progressHelp(goal: SavingsGoal, target: string, locale: string) {
  const targetCents = amountCents(target, locale)
  if (targetCents === null) return undefined
  const contributed = toCents(goal.contributed)
  if (contributed >= targetCents) return 'Já atingiste este valor.'
  return `Passas a ter ${Math.floor((contributed * 100) / targetCents)} %.`
}
