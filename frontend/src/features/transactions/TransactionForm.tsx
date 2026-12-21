import { zodResolver } from '@hookform/resolvers/zod'
import { Repeat } from 'lucide-react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { LockedField } from '@/components/LockedField'
import { SegmentedRadio } from '@/components/SegmentedRadio'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { SelectItem } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import type { Account } from '@/features/accounts/types'
import { Notice } from '@/features/auth/Notice'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { CategoryOptions } from '@/features/categories/CategoryOptions'
import type { Category } from '@/features/categories/tree'
import { monthlyFrom } from '@/features/recurrences/nextMonth'
import { amountExample, numericDate, today as todayIn } from '@/lib/format'
import { ENTRY_OPTIONS, type EntryType } from './entry'
import { ENTRY_KIND_LABEL, ENTRY_KIND_OPTIONS } from './types'
import { transactionSchema, type TransactionValues } from './schema'

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

/** O texto por baixo de "Repetir todos os meses": diz quando é criada a próxima. */
function repeatHelp(on: boolean, date: string, today: string, locale: string) {
  if (!on || !isDate(date)) return 'Cria uma recorrência mensal a partir desta transação.'
  // a regra começa no mês seguinte, para a transação deste mês não aparecer duas vezes
  const { startDate } = monthlyFrom(date)
  const next = `A próxima é criada a ${numericDate(startDate, locale)}.`
  return startDate < today ? `${next} Vamos criar também as dos meses que já passaram.` : next
}

type Props = {
  categories: Category[]
  accounts: Account[]
  /** O do perfil: o montante escreve-se e valida-se à maneira dele. */
  locale: string
  defaultValues?: Partial<TransactionValues>
  /** Ao editar, a conta e o tipo não se mudam. */
  editing?: boolean
  /** Se falhar, os erros da API aparecem nos campos. */
  onSubmit: (values: TransactionValues) => unknown
  onCancel?: () => void
  /** Com ela, o tipo tem uma terceira opção, "Transferência", que troca de formulário. */
  onPickTransfer?: () => void
  /** YYYY-MM-DD no fuso do utilizador; sem ela, o do browser. */
  today?: string
}

export function TransactionForm({
  categories: allCategories,
  accounts: allAccounts,
  locale,
  defaultValues,
  editing = false,
  onSubmit,
  onCancel,
  onPickTransfer,
  today = todayIn(),
}: Props) {
  const accounts = allAccounts.filter((a) => !a.archived)
  const form = useForm<TransactionValues>({
    resolver: zodResolver(transactionSchema(locale)),
    defaultValues: {
      type: 'EXPENSE',
      accountId: accounts.length === 1 ? accounts[0].id : '',
      categoryId: '',
      amount: '',
      date: '',
      description: '',
      ...defaultValues,
    },
  })
  const [type, date] = useWatch({ control: form.control, name: ['type', 'date'] })
  // a categoria de uma transação antiga pode já estar arquivada
  const categories = allCategories.filter(
    (c) => c.kind === type && (!c.archived || c.id === defaultValues?.categoryId),
  )

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit(values)
    } catch (e) {
      applyApiErrors(form, e)
    }
  })

  const { errors, isSubmitting } = form.formState

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {errors.root && <Notice tone="error">{errors.root.message}</Notice>}
      <SegmentedRadio<EntryType>
        label="Tipo"
        options={onPickTransfer ? ENTRY_OPTIONS : ENTRY_KIND_OPTIONS}
        value={type}
        disabled={editing}
        onValueChange={(next) => {
          if (next === 'TRANSFER') return onPickTransfer?.()
          form.setValue('type', next)
          // a categoria escolhida é do outro tipo
          form.setValue('categoryId', '')
        }}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          form={form}
          name="amount"
          label="Montante"
          placeholder={amountExample(0, locale)}
          inputMode="decimal"
          autoComplete="off"
        />
        <TextField form={form} name="date" label="Data" type="date" />
      </div>
      {editing ? (
        <LockedField
          id="accountId"
          label="Conta"
          value={allAccounts.find((a) => a.id === defaultValues?.accountId)?.name ?? ''}
          help="A conta não se muda. Estorna esta transação e cria outra na conta certa."
        />
      ) : (
        <SelectField form={form} name="accountId" label="Conta" placeholder="Escolhe uma conta">
          {accounts.map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.name}
            </SelectItem>
          ))}
        </SelectField>
      )}
      <SelectField
        form={form}
        name="categoryId"
        label="Categoria"
        placeholder="Escolhe uma categoria"
        help={`Só categorias de ${ENTRY_KIND_LABEL[type].toLowerCase()}.`}
      >
        <CategoryOptions categories={categories} />
      </SelectField>
      <TextField form={form} name="description" label="Descrição" autoComplete="off" />
      {!editing && (
        <Controller
          control={form.control}
          name="repeatMonthly"
          render={({ field }) => (
            <div className="flex items-center gap-3 rounded-lg bg-muted/50 px-4 py-3">
              <Repeat aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <div className="flex-1">
                <label htmlFor="repeatMonthly" className="block text-sm font-medium">
                  Repetir todos os meses
                </label>
                <p id="repeatMonthly-help" className="text-xs text-muted-foreground">
                  {repeatHelp(!!field.value, date, today, locale)}
                </p>
              </div>
              <Switch
                id="repeatMonthly"
                ref={field.ref}
                checked={!!field.value}
                onCheckedChange={field.onChange}
                onBlur={field.onBlur}
                aria-describedby="repeatMonthly-help"
              />
            </div>
          )}
        />
      )}
      <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {editing ? 'Guardar alterações' : 'Guardar transação'}
        </Button>
      </DialogFooter>
    </form>
  )
}
