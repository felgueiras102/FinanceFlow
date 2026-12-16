import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { LockedField } from '@/components/LockedField'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SelectItem } from '@/components/ui/select'
import { Notice } from '@/features/auth/Notice'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { useSession } from '@/features/auth/useSession'
import { today } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useCreateAccount, useUpdateAccount } from './api'
import { accountSchema, toApiAmount, type AccountValues } from './schema'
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
        // Sem descrição: cada campo tem a sua ajuda.
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
        className="p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-135"
      >
        <DialogHeader>
          <DialogTitle className="text-xl">{account ? 'Editar conta' : 'Nova conta'}</DialogTitle>
        </DialogHeader>
        {/* Só é montado com o diálogo aberto, por isso cada abertura começa com os valores iniciais. */}
        <AccountForm account={account} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function AccountForm({ account, onSaved }: { account?: Account; onSaved: () => void }) {
  const { data: me } = useSession()
  const create = useCreateAccount()
  const update = useUpdateAccount()
  const form = useForm<AccountValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      name: account?.name ?? '',
      type: account?.type ?? 'CHECKING',
      // Ao editar, estes dois campos não aparecem nem são enviados.
      openingBalance: '0,00',
      openingDate: today(me?.timezone),
    },
  })

  const onSubmit = form.handleSubmit(async ({ name, type, openingBalance, openingDate }) => {
    try {
      if (account) {
        await update.mutateAsync({ id: account.id, name, type })
      } else {
        await create.mutateAsync({
          name,
          type,
          openingBalance: toApiAmount(openingBalance),
          openingDate,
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
      >
        {ACCOUNT_TYPES.map((type) => (
          <SelectItem key={type} value={type}>
            {ACCOUNT_TYPE_LABEL[type]}
          </SelectItem>
        ))}
      </SelectField>
      <div className={cn('grid gap-4', !account && 'sm:grid-cols-2')}>
        {!account && (
          <TextField
            form={form}
            name="openingBalance"
            label="Saldo inicial"
            help="Quanto tinha a conta na data de abertura."
            autoComplete="off"
          />
        )}
        <LockedField
          id="currency"
          label="Moeda"
          value={account?.currency ?? me?.baseCurrency ?? ''}
          help="É a tua moeda base."
        />
      </div>
      {!account && (
        <TextField form={form} name="openingDate" label="Data de abertura" type="date" />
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
