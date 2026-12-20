import type { ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { LockedField } from '@/components/LockedField'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { SelectItem } from '@/components/ui/select'
import type { Account } from '@/features/accounts/types'
import { Notice } from '@/features/auth/Notice'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { amountExample, amountInput, money, parseAmount } from '@/lib/format'
import { cn } from '@/lib/utils'
import { transferAmount, transferSchema, type TransferValues } from './schema'
import { fromCents, toCents, type Transfer } from './types'

type Props = {
  /** Todas as contas, arquivadas incluídas: ao editar, as contas da transferência podem já estar arquivadas. */
  accounts: Account[]
  locale: string
  defaultDate: string
  /** Com ela, edita: as contas ficam bloqueadas. */
  transfer?: Transfer
  /** Escolha do tipo, quando o formulário está dentro do diálogo "Nova transação". */
  typeSwitch?: ReactNode
  /** Se falhar, os erros da API aparecem nos campos. */
  onSubmit: (values: TransferValues) => unknown
  onCancel?: () => void
}

export function TransferForm({
  accounts: allAccounts,
  locale,
  defaultDate,
  transfer,
  typeSwitch,
  onSubmit,
  onCancel,
}: Props) {
  const accounts = allAccounts.filter((a) => !a.archived)
  const form = useForm<TransferValues>({
    resolver: zodResolver(transferSchema(locale)),
    defaultValues: transfer
      ? {
          fromAccountId: transfer.fromAccountId,
          toAccountId: transfer.toAccountId,
          amount: amountInput(transfer.amount, locale),
          date: transfer.date,
          description: transfer.description,
        }
      : { fromAccountId: '', toAccountId: '', amount: '', date: defaultDate, description: '' },
  })
  const [fromId, toId, amount] = useWatch({
    control: form.control,
    name: ['fromAccountId', 'toAccountId', 'amount'],
  })
  const nameOf = (id: string) => allAccounts.find((a) => a.id === id)?.name ?? ''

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
      {typeSwitch}
      <div className="grid gap-4 sm:grid-cols-2">
        {transfer ? (
          <>
            <LockedField
              id="fromAccountId"
              label="De"
              value={nameOf(transfer.fromAccountId)}
              help="As contas não se mudam."
            />
            <LockedField
              id="toAccountId"
              label="Para"
              value={nameOf(transfer.toAccountId)}
              help="Estorna e cria outra transferência."
            />
          </>
        ) : (
          <>
            <SelectField form={form} name="fromAccountId" label="De" placeholder="Conta de origem">
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectField>
            <SelectField form={form} name="toAccountId" label="Para" placeholder="Conta de destino">
              {/* a origem não pode ser também o destino */}
              {accounts
                .filter((a) => a.id !== fromId)
                .map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
            </SelectField>
          </>
        )}
      </div>
      {!transfer && (
        <p className="-mt-2 text-xs text-muted-foreground">
          Só aparecem contas ativas. A conta de origem não aparece no destino.
        </p>
      )}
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
      <TextField form={form} name="description" label="Descrição" autoComplete="off" />
      {!transfer && (
        <BalancePreview
          from={accounts.find((a) => a.id === fromId)}
          to={fromId === toId ? undefined : accounts.find((a) => a.id === toId)}
          amount={amount}
          locale={locale}
        />
      )}
      <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {transfer ? 'Guardar' : 'Transferir'}
        </Button>
      </DialogFooter>
    </form>
  )
}

type PreviewProps = { from?: Account; to?: Account; amount: string; locale: string }

/** Só uma previsão, para se ver de onde sai o dinheiro: quem faz as contas é a API. */
function BalancePreview({ from, to, amount, locale }: PreviewProps) {
  const valid = transferAmount(locale).safeParse(amount)
  const parsed = valid.success ? parseAmount(valid.data, locale) : null
  if (!from || !to || parsed === null) return null
  const cents = toCents(parsed)
  const rows = [
    { account: from, after: toCents(from.balance) - cents },
    { account: to, after: toCents(to.balance) + cents },
  ]
  return (
    <section aria-label="Saldos depois da transferência" className="rounded-lg bg-muted px-4 py-3">
      <dl className="space-y-1.5 text-sm">
        {rows.map(({ account, after }) => (
          <div key={account.id} className="flex flex-wrap items-center justify-between gap-x-4">
            <dt className="text-muted-foreground">{account.name}</dt>
            <dd className="flex items-center gap-1.5 tabular-nums">
              <span className="text-muted-foreground">
                {money(account.balance, locale, account.currency)}
              </span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
              <span className="sr-only">passa a</span>
              <span className={cn('font-semibold', after < 0 && 'text-erro-texto')}>
                {money(fromCents(after), locale, account.currency)}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
