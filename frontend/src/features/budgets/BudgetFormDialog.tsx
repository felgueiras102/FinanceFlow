import type { ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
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
import { toCents } from '@/features/transfers/types'
import { apiAmount } from '@/lib/amount-field'
import { ApiError } from '@/lib/api'
import { amountExample, amountInput, currencySymbol, money, parseAmount } from '@/lib/format'
import { useCreateBudget, useDeleteBudget, useUpdateBudget } from './api'
import { BudgetRow } from './BudgetRow'
import { monthLabel } from './month'
import { budgetSchema, type BudgetValues } from './schema'
import type { Budget } from './types'

const DUPLICATE = 'Já existe um orçamento para esta categoria neste mês.'

type Props = {
  /** Sem ele, cria um orçamento novo no `month`. */
  budget?: Budget
  month: string
  /** Os orçamentos do mês: as categorias que já têm um não aparecem na lista. */
  budgets: Budget[]
  categories: Category[]
  /** Em vez do formulário de criação, enquanto faltam as categorias (ver o dataFallback). */
  fallback?: ReactNode
  locale: string
  currency: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: (event: Event) => void
}

export function BudgetFormDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  fallback,
  ...props
}: Props) {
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
        {/* Ao editar, a categoria não muda: não são precisas as outras. */}
        {(!budget && fallback) || <BudgetForm {...props} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

/** O orçamento como fica com `limit` (decimal da API). Sem um limite válido e positivo, null. */
function previewWith(budget: Budget, limit: string | null): Budget | null {
  if (limit === null || !(Number(limit) > 0)) return null
  const remaining = Number(limit) - Number(budget.spent)
  return {
    ...budget,
    limit,
    remaining: remaining.toFixed(2),
    // como a API: arredondado para baixo, em cêntimos inteiros
    percent: Math.floor((toCents(budget.spent) * 100) / toCents(limit)),
  }
}

type FormProps = Omit<Props, 'open' | 'onOpenChange' | 'onCloseAutoFocus' | 'fallback'> & {
  onDone: () => void
}

function BudgetForm({ budget, month, budgets, categories, locale, currency, onDone }: FormProps) {
  const create = useCreateBudget()
  const update = useUpdateBudget()
  const remove = useDeleteBudget()
  const form = useForm<BudgetValues>({
    resolver: zodResolver(budgetSchema(locale)),
    defaultValues: {
      categoryId: budget?.categoryId ?? '',
      limit: budget ? amountInput(budget.limit, locale) : '',
    },
  })

  // Também se pode orçamentar uma subcategoria: aparecem por baixo da mãe.
  const available = categories.filter(
    (c) => c.kind === 'EXPENSE' && !c.archived && !budgets.some((b) => b.categoryId === c.id),
  )
  const noneLeft = !budget && available.length === 0

  const onSubmit = form.handleSubmit(async ({ categoryId, limit }) => {
    try {
      const amount = apiAmount(limit, locale)
      if (budget) await update.mutateAsync({ id: budget.id, limit: amount })
      else await create.mutateAsync({ categoryId, month, limit: amount })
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
  const typed = useWatch({ control: form.control, name: 'limit' })
  const preview = budget && previewWith(budget, parseAmount(typed, locale))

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
        placeholder={amountExample(0, locale)}
        suffix={currencySymbol(currency, locale)}
        help={budget ? `Era ${money(budget.limit, locale, budget.currency)}.` : undefined}
      />
      {preview ? (
        // o mesmo cálculo que a lista vai mostrar depois de guardar
        <section aria-label="Com este limite" className="rounded-lg bg-muted/60 p-3">
          <h3 className="mb-2 text-xs font-medium text-muted-foreground">Com este limite</h3>
          <BudgetRow budget={preview} locale={locale} />
        </section>
      ) : (
        <Notice tone="info">O gasto inclui as subcategorias.</Notice>
      )}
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
