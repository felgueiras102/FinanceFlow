import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { LockedField } from '@/components/LockedField'
import { SelectField } from '@/components/SelectField'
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
import { SelectItem } from '@/components/ui/select'
import { Notice } from '@/features/auth/Notice'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { apiAmount } from '@/lib/amount-field'
import { currencyLabel, today } from '@/lib/format'
import { useFormat } from '@/lib/useFormat'
import { useCreateAccount, useUpdateAccount } from './api'
import { accountSchema, type AccountValues } from './schema'
import { ACCOUNT_TYPE_LABEL, ACCOUNT_TYPES, type Account } from './types'

type Props = {
  account?: Account
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: (event: Event) => void
}

/** Sem `account`, cria uma conta nova. */
export function AccountFormDialog({ account, open, onOpenChange, onCloseAutoFocus }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Na criação não há descrição: cada campo tem a sua ajuda.
        {...(!account && { 'aria-describedby': undefined })}
        onCloseAutoFocus={onCloseAutoFocus}
        className="p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-135"
      >
        <DialogHeader>
          <DialogTitle className="text-xl">{account ? 'Editar conta' : 'Nova conta'}</DialogTitle>
          {account && (
            <DialogDescription className="wrap-anywhere">{account.name}</DialogDescription>
          )}
        </DialogHeader>
        {/* Só é montado com o diálogo aberto, por isso cada abertura começa com os valores iniciais. */}
        <AccountForm account={account} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function AccountForm({ account, onSaved }: { account?: Account; onSaved: () => void }) {
  const { locale, currency, timeZone, amountExample, amountInput } = useFormat()
  const create = useCreateAccount()
  const update = useUpdateAccount()
  const form = useForm<AccountValues>({
    resolver: zodResolver(accountSchema(locale)),
    defaultValues: {
      name: account?.name ?? '',
      type: account?.type ?? 'CHECKING',
      // Ao editar, o saldo inicial não aparece nem é enviado.
      openingBalance: amountExample(0),
      creditLimit: account?.creditLimit ? amountInput(account.creditLimit) : '',
    },
  })
  const isCard = useWatch({ control: form.control, name: 'type' }) === 'CREDIT_CARD'

  const onSubmit = form.handleSubmit(async ({ name, type, openingBalance, ...rest }) => {
    // Fora dos cartões o campo não se vê: a API apaga o limite quando o tipo deixa de ser cartão.
    const creditLimit =
      type === 'CREDIT_CARD' && rest.creditLimit ? apiAmount(rest.creditLimit, locale) : ''
    try {
      if (account) {
        const changed =
          type === 'CREDIT_CARD' && Number(creditLimit || 0) !== Number(account.creditLimit ?? 0)
        await update.mutateAsync({
          id: account.id,
          name,
          type,
          // "" apaga o limite; sem o campo, fica como está
          ...(changed && { creditLimit }),
        })
      } else {
        await create.mutateAsync({
          name,
          type,
          openingBalance: apiAmount(openingBalance, locale),
          // o saldo inicial é o de hoje: "quanto tem a conta neste momento"
          openingDate: today(timeZone),
          ...(creditLimit && { creditLimit }),
        })
      }
      onSaved()
    } catch (e) {
      applyApiErrors(form, e)
    }
  })

  const { errors, isSubmitting } = form.formState

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {errors.root && <Notice tone="error">{errors.root.message}</Notice>}
      <TextField form={form} name="name" label="Nome" autoComplete="off" />
      <SelectField
        form={form}
        name="type"
        label="Tipo"
        help="Conta à ordem, poupança, dinheiro ou cartão de crédito."
        // o limite é só dos cartões: cada mudança de tipo começa sem ele
        onValueChange={() => form.setValue('creditLimit', '')}
      >
        {ACCOUNT_TYPES.map((type) => (
          <SelectItem key={type} value={type}>
            {ACCOUNT_TYPE_LABEL[type]}
          </SelectItem>
        ))}
      </SelectField>
      {isCard && (
        <TextField
          form={form}
          name="creditLimit"
          label="Limite de crédito (opcional)"
          help="Só para ver quanto já usaste. Podes registar despesas acima dele."
          inputMode="decimal"
          autoComplete="off"
        />
      )}
      {account ? (
        <Notice tone="info">
          O saldo é calculado a partir das transações. Para o corrigires, regista uma transação.
        </Notice>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            form={form}
            name="openingBalance"
            label="Saldo inicial"
            help="Quanto tem a conta neste momento."
            inputMode="decimal"
            autoComplete="off"
          />
          <LockedField
            id="currency"
            label="Moeda"
            value={currencyLabel(currency, locale)}
            help="É a tua moeda base."
          />
        </div>
      )}
      <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isSubmitting}>
          {account ? 'Guardar' : 'Criar conta'}
        </Button>
      </DialogFooter>
    </form>
  )
}
