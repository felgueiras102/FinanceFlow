import { zodResolver } from '@hookform/resolvers/zod'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { LockedField } from '@/components/LockedField'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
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
import { ApiError } from '@/lib/api'
import { currencyLabel, today } from '@/lib/format'
import { useFormat } from '@/lib/useFormat'
import { useCreateAccount, useUpdateAccount } from './api'
import { accountSchema, blankHidden, type AccountValues } from './schema'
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
        className="p-6 sm:max-w-135"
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

const normalizeIban = (iban: string) => iban.replace(/\s+/g, '').toUpperCase()

/** "PT50000201231234567890154" → "PT50 0002 0123 1234 5678 9015 4", para ler e corrigir. */
const groupIban = (iban: string) => iban.replace(/(.{4})(?=.)/g, '$1 ')

function AccountForm({ account, onSaved }: { account?: Account; onSaved: () => void }) {
  const { locale, currency, timeZone, amountExample, amountInput } = useFormat()
  const create = useCreateAccount()
  const update = useUpdateAccount()
  const todayDate = today(timeZone)
  const resolve = zodResolver(accountSchema(locale, todayDate))
  const form = useForm<AccountValues>({
    resolver: (values, context, options) => resolve(blankHidden(values), context, options),
    defaultValues: {
      name: account?.name ?? '',
      type: account?.type ?? 'CHECKING',
      // Ao editar, o saldo inicial não aparece nem é enviado.
      openingBalance: amountExample(0),
      // por omissão, hoje: para registar movimentos antigos, escolhe-se uma data anterior
      openingDate: todayDate,
      creditLimit: account?.creditLimit ? amountInput(account.creditLimit) : '',
      institution: account?.institution ?? '',
      iban: account?.iban ? groupIban(account.iban) : '',
      cardLastDigits: account?.cardLastDigits ?? '',
    },
  })
  const type = useWatch({ control: form.control, name: 'type' })
  const openingDate = useWatch({ control: form.control, name: 'openingDate' })
  const [showDetails, setShowDetails] = useState(false)
  const isCard = type === 'CREDIT_CARD'
  const hasIban = type === 'CHECKING' || type === 'SAVINGS'

  const onSubmit = form.handleSubmit(
    async ({ name, type, openingBalance, openingDate, ...rest }) => {
      // o que o tipo não mostra vai vazio: a API apaga-o
      const iban = type === 'CHECKING' || type === 'SAVINGS' ? normalizeIban(rest.iban) : ''
      const cardLastDigits = type === 'CREDIT_CARD' ? rest.cardLastDigits.trim() : ''
      const institution = type === 'CASH' ? '' : rest.institution.trim()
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
            // como o limite: só o que mudou ("" apaga)
            ...(institution !== (account.institution ?? '') && { institution }),
            ...(iban !== (account.iban ?? '') && { iban }),
            ...(cardLastDigits !== (account.cardLastDigits ?? '') && { cardLastDigits }),
          })
        } else {
          await create.mutateAsync({
            name,
            type,
            openingBalance: apiAmount(openingBalance, locale),
            // o saldo inicial é o desse dia; a API recusa movimentos anteriores a ele
            openingDate,
            ...(creditLimit && { creditLimit }),
            ...(institution && { institution }),
            ...(iban && { iban }),
            ...(cardLastDigits && { cardLastDigits }),
          })
        }
        onSaved()
      } catch (e) {
        applyApiErrors(form, e)
        // só o backend confirma os dígitos de controlo: a mensagem dele vem em inglês
        if (e instanceof ApiError && e.problem.errors?.iban) {
          form.setError('iban', { message: 'Este IBAN não é válido. Confirma os dígitos.' })
        }
      }
    },
  )

  const { errors, isSubmitting } = form.formState
  // um erro num campo escondido tem de se ver
  const detailsOpen =
    showDetails ||
    !!(errors.institution || errors.iban || errors.cardLastDigits || errors.openingDate)

  const bankFields = (
    <>
      {type !== 'CASH' && (
        <TextField
          form={form}
          name="institution"
          label={isCard ? 'Emissor (opcional)' : 'Banco (opcional)'}
          help={isCard ? 'Por exemplo, Visa ou Mastercard.' : 'Por exemplo, CGD.'}
          autoComplete="off"
        />
      )}
      {hasIban && (
        <TextField
          form={form}
          name="iban"
          label="IBAN (opcional)"
          help="Na lista só aparecem os 4 últimos caracteres."
          autoComplete="off"
          spellCheck={false}
        />
      )}
      {isCard && (
        <TextField
          form={form}
          name="cardLastDigits"
          label="Últimos 4 dígitos (opcional)"
          help="Nunca o número completo do cartão."
          inputMode="numeric"
          maxLength={4}
          autoComplete="off"
        />
      )}
    </>
  )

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
            {type === 'CHECKING' ? 'Conta à ordem' : ACCOUNT_TYPE_LABEL[type]}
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
        <>
          {bankFields}
          <Notice tone="info">
            O saldo é calculado a partir das transações. Para o corrigires, regista uma transação.
          </Notice>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              form={form}
              name="openingBalance"
              label="Saldo inicial"
              help={
                openingDate === todayDate
                  ? 'Quanto tem a conta neste momento.'
                  : 'Quanto tinha a conta na data de abertura.'
              }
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
          {/* o Figma "Nova conta" só pede o essencial: o resto abre-se a pedido */}
          <Collapsible open={detailsOpen} onOpenChange={setShowDetails} className="space-y-4">
            <CollapsibleTrigger asChild>
              <Button type="button" variant="link" size="sm" className="px-0 text-texto-destaque">
                Mais detalhes (opcional)
                <ChevronDown
                  aria-hidden="true"
                  className={detailsOpen ? 'rotate-180' : undefined}
                />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4">
              {bankFields}
              <TextField
                form={form}
                name="openingDate"
                label="Data de abertura"
                help="Podes registar movimentos a partir deste dia."
                type="date"
                // não há contas abertas no futuro (o schema também o recusa)
                max={todayDate}
              />
            </CollapsibleContent>
          </Collapsible>
        </>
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
