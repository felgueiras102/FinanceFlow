import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { LockedField } from '@/components/LockedField'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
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
import { CategoryOptions } from '@/features/categories/CategoryOptions'
import type { Category } from '@/features/categories/tree'
import { ApiError } from '@/lib/api'
import { useCreateBudget, useDeleteBudget, useUpdateBudget } from './api'
import { monthLabel } from './month'
import { budgetSchema, toApiAmount, type BudgetValues } from './schema'
import type { Budget } from './types'

const DUPLICATE = 'Já existe um orçamento para esta categoria neste mês.'

type Props = {
  /** Sem ele, cria um orçamento novo no `month`. */
  budget?: Budget
  month: string
  /** Os orçamentos do mês: as categorias que já têm um não aparecem na lista. */
  budgets: Budget[]
  categories: Category[]
  locale: string
  currency: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: (event: Event) => void
}

export function BudgetFormDialog({ open, onOpenChange, onCloseAutoFocus, ...props }: Props) {
  const { budget, month, locale } = props
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="p-6 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">
            {budget ? 'Editar orçamento' : 'Novo orçamento'}
          </DialogTitle>
          <DialogDescription>{monthLabel(budget?.month ?? month, locale, true)}</DialogDescription>
        </DialogHeader>
        {/* Só é montado com o diálogo aberto, por isso cada abertura começa com os valores iniciais. */}
        <BudgetForm {...props} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

type FormProps = Omit<Props, 'open' | 'onOpenChange' | 'onCloseAutoFocus'> & {
  onDone: () => void
}

function BudgetForm({ budget, month, budgets, categories, locale, currency, onDone }: FormProps) {
  const create = useCreateBudget()
  const update = useUpdateBudget()
  const remove = useDeleteBudget()
  const form = useForm<BudgetValues>({
    resolver: zodResolver(budgetSchema),
    defaultValues: {
      categoryId: budget?.categoryId ?? '',
      limit: budget ? budget.limit.replace('.', ',') : '',
    },
  })

  // Também se pode orçamentar uma subcategoria: aparecem por baixo da mãe.
  const available = categories.filter(
    (c) => c.kind === 'EXPENSE' && !c.archived && !budgets.some((b) => b.categoryId === c.id),
  )
  const noneLeft = !budget && available.length === 0

  const onSubmit = form.handleSubmit(async ({ categoryId, limit }) => {
    try {
      if (budget) await update.mutateAsync({ id: budget.id, limit: toApiAmount(limit) })
      else await create.mutateAsync({ categoryId, month, limit: toApiAmount(limit) })
      onDone()
    } catch (e) {
      if (e instanceof ApiError && e.problem.status === 409) {
        form.setError(budget ? 'root' : 'categoryId', { message: DUPLICATE })
      } else {
        applyApiErrors(form, e)
      }
    }
  })

  const { errors, isSubmitting } = form.formState

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {errors.root && <Notice tone="error">{errors.root.message}</Notice>}
      {budget ? (
        <LockedField
          id="category"
          label="Categoria"
          value={budget.categoryName}
          help="A categoria e o mês não mudam. Para outra categoria, cria outro orçamento."
        />
      ) : noneLeft ? (
        <Notice tone="info">Todas as categorias de despesa já têm orçamento neste mês.</Notice>
      ) : (
        <SelectField
          form={form}
          name="categoryId"
          label="Categoria"
          placeholder="Escolhe uma categoria"
          help="Só categorias de despesa sem orçamento neste mês."
        >
          <CategoryOptions categories={available} />
        </SelectField>
      )}
      <TextField
        form={form}
        name="limit"
        label="Limite do mês"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        suffix={currencySymbol(currency, locale)}
      />
      <Notice tone="info">O gasto inclui as subcategorias.</Notice>
      <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        {budget && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" className="mr-auto text-destructive">
                Remover
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remover o orçamento de {budget.categoryName}?</AlertDialogTitle>
                <AlertDialogDescription>As transações não são afetadas.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() => remove.mutate(budget.id, { onSuccess: onDone })}
                >
                  Remover
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isSubmitting || noneLeft}>
          {budget ? 'Guardar' : 'Criar orçamento'}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** "€" para EUR; o símbolo da moeda no locale do utilizador. */
function currencySymbol(currency: string, locale: string) {
  return (
    new Intl.NumberFormat(locale.replace('_', '-'), { style: 'currency', currency })
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value ?? currency
  )
}
