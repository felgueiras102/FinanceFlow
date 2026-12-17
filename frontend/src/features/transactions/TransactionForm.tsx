import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { LockedField } from '@/components/LockedField'
import { SegmentedRadio } from '@/components/SegmentedRadio'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { SelectItem } from '@/components/ui/select'
import type { Account } from '@/features/accounts/types'
import { Notice } from '@/features/auth/Notice'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { CategoryOptions } from '@/features/categories/CategoryOptions'
import { KIND_LABEL, KIND_OPTIONS, type Category } from '@/features/categories/tree'
import { ENTRY_OPTIONS, type EntryType } from './entry'
import { transactionSchema, type TransactionValues } from './schema'

type Props = {
  categories: Category[]
  accounts: Account[]
  defaultValues?: Partial<TransactionValues>
  /** Ao editar, a conta e o tipo não se mudam. */
  editing?: boolean
  /** Se falhar, os erros da API aparecem nos campos. */
  onSubmit: (values: TransactionValues) => unknown
  onCancel?: () => void
  /** Com ela, o tipo tem uma terceira opção, "Transferência", que troca de formulário. */
  onPickTransfer?: () => void
}

export function TransactionForm({
  categories: allCategories,
  accounts: allAccounts,
  defaultValues,
  editing = false,
  onSubmit,
  onCancel,
  onPickTransfer,
}: Props) {
  const accounts = allAccounts.filter((a) => !a.archived)
  const form = useForm<TransactionValues>({
    resolver: zodResolver(transactionSchema),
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
  const type = useWatch({ control: form.control, name: 'type' })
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
        options={onPickTransfer ? ENTRY_OPTIONS : KIND_OPTIONS}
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
          placeholder="0,00"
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
        help={`Só categorias de ${KIND_LABEL[type].toLowerCase()}.`}
      >
        <CategoryOptions categories={categories} />
      </SelectField>
      <TextField form={form} name="description" label="Descrição" autoComplete="off" />
      <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {editing ? 'Guardar' : 'Guardar transação'}
        </Button>
      </DialogFooter>
    </form>
  )
}
