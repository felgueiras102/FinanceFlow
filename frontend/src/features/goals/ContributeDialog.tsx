import type { ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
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
import { Progress } from '@/components/ui/progress'
import { SelectItem } from '@/components/ui/select'
import type { Account } from '@/features/accounts/types'
import { Notice } from '@/features/auth/Notice'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { fromCents, toCents } from '@/features/transfers/types'
import { apiAmount } from '@/lib/amount-field'
import { amountExample, currencySymbol, money } from '@/lib/format'
import { isGoalClosed, useContribute } from './api'
import { amountCents, contributionSchema, type ContributionValues } from './schema'
import type { SavingsGoal } from './types'

type Props = {
  goal?: SavingsGoal
  /** As contas ativas, com o reservado e o disponível da #48. */
  accounts: Account[]
  /** Em vez do formulário, enquanto faltam as contas (ver o dataFallback). */
  fallback?: ReactNode
  locale: string
  /** Hoje (YYYY-MM-DD) no fuso do utilizador: a data por defeito. */
  today: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: (event: Event) => void
}

export function ContributeDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  fallback,
  ...props
}: Props) {
  const { goal, locale } = props
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="p-6 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">Contribuir</DialogTitle>
          {goal && (
            <DialogDescription className="wrap-anywhere">
              {goal.name} · {money(goal.contributed, locale, goal.currency)} de{' '}
              {money(goal.targetAmount, locale, goal.currency)}
            </DialogDescription>
          )}
        </DialogHeader>
        {/* Só é montado com o diálogo aberto, por isso cada abertura começa com os valores iniciais. */}
        {goal &&
          (fallback ?? (
            <ContributeForm {...props} goal={goal} onDone={() => onOpenChange(false)} />
          ))}
      </DialogContent>
    </Dialog>
  )
}

type FormProps = Omit<Props, 'open' | 'onOpenChange' | 'onCloseAutoFocus' | 'fallback' | 'goal'> & {
  goal: SavingsGoal
  onDone: () => void
}

/**
 * A conta sugerida: a que tem mais dinheiro livre, e não a primeira por ordem alfabética (que podia
 * ser um cartão de crédito em dívida).
 */
const mostAvailable = (accounts: Account[]) =>
  accounts.reduce<Account | undefined>(
    (best, a) => (!best || Number(a.available) > Number(best.available) ? a : best),
    undefined,
  )

function ContributeForm({ goal, accounts: allAccounts, locale, today, onDone }: FormProps) {
  const qc = useQueryClient()
  const contribute = useContribute()
  // a API recusa (422) uma conta noutra moeda
  const accounts = allAccounts.filter((a) => !a.archived && a.currency === goal.currency)
  const form = useForm<ContributionValues>({
    resolver: zodResolver(contributionSchema(locale)),
    defaultValues: {
      accountId: mostAvailable(accounts)?.id ?? '',
      amount: '',
      date: today,
      note: '',
    },
  })
  const [accountId, amount] = useWatch({ control: form.control, name: ['accountId', 'amount'] })
  const account = accounts.find((a) => a.id === accountId)
  const cents = amountCents(amount, locale)
  const fmt = (value: string | number) => money(value, locale, goal.currency)
  // available − valor < 0: a conta fica com mais reservado do que saldo. Avisa, mas não bloqueia.
  const overAllocated =
    account !== undefined && cents !== null && toCents(account.available) - cents < 0
  // reservado + valor > alvo: o objetivo fica acima dos 100 %. Também só avisa.
  const saved = toCents(goal.contributed)
  const target = toCents(goal.targetAmount)
  const overTarget = cents !== null && saved + cents > target
  const warns = overAllocated || overTarget

  const onSubmit = form.handleSubmit(async ({ accountId, amount, date, note }) => {
    try {
      await contribute.mutateAsync({
        goalId: goal.id,
        body: { accountId, amount: apiAmount(amount, locale), date, ...(note && { note }) },
      })
      onDone()
    } catch (e) {
      if (isGoalClosed(e)) {
        toast.error('Este objetivo já não aceita contribuições.')
        void qc.invalidateQueries({ queryKey: ['savings-goals'] })
        onDone()
      } else {
        applyApiErrors(form, e)
      }
    }
  })

  const { errors, isSubmitting } = form.formState

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {errors.root && <Notice tone="error">{errors.root.message}</Notice>}
      {accounts.length === 0 ? (
        <Notice tone="info">
          Precisas de uma conta ativa em {goal.currency} para reservar dinheiro para este objetivo.
        </Notice>
      ) : (
        <SelectField
          form={form}
          name="accountId"
          label="Conta"
          placeholder="Escolhe uma conta"
          help={account ? `Disponível: ${fmt(account.available)}` : undefined}
        >
          {accounts.map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.name}
            </SelectItem>
          ))}
        </SelectField>
      )}
      <div className="grid grid-cols-2 gap-3">
        <TextField
          form={form}
          name="amount"
          label="Quanto"
          inputMode="decimal"
          autoComplete="off"
          placeholder={amountExample(0, locale)}
          suffix={currencySymbol(goal.currency, locale)}
        />
        <TextField form={form} name="date" label="Data" type="date" />
      </div>
      <TextField
        form={form}
        name="note"
        label="Nota"
        help="Opcional."
        autoComplete="off"
        maxLength={255}
      />
      <div aria-live="polite" className="space-y-4 empty:hidden">
        {overAllocated ? (
          <Notice tone="warning" title="Estás a reservar mais do que tens">
            {account.name} tem {fmt(account.balance)} e ficas com{' '}
            {fmt(fromCents(toCents(account.allocated) + cents))} reservados. Podes continuar, mas
            faltam {fmt(fromCents(cents - toCents(account.available)))} para cobrir as reservas.
          </Notice>
        ) : (
          cents !== null && <Preview goal={goal} cents={cents} fmt={fmt} />
        )}
        {overTarget && (
          <Notice tone="warning" title="Passas o valor do objetivo">
            {saved < target
              ? `Com esta reserva passas o objetivo em ${fmt(fromCents(saved + cents - target))}. Podes continuar, mas só precisas de ${fmt(fromCents(target - saved))}.`
              : 'O objetivo já está atingido. Podes continuar, mas esta reserva fica acima do alvo.'}
          </Notice>
        )}
      </div>
      {!overAllocated && (
        <p className="text-xs text-muted-foreground">
          É uma reserva. O dinheiro continua na conta e o saldo não muda.
        </p>
      )}
      <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isSubmitting || accounts.length === 0}>
          {warns ? 'Reservar na mesma' : 'Reservar'}
        </Button>
      </DialogFooter>
    </form>
  )
}

type PreviewProps = { goal: SavingsGoal; cents: number; fmt: (value: number) => string }

/** Como fica o objetivo depois desta contribuição. Só uma previsão: quem faz as contas é a API. */
function Preview({ goal, cents, fmt }: PreviewProps) {
  const after = toCents(goal.contributed) + cents
  const target = toCents(goal.targetAmount)
  // arredondado para baixo, como o progressPercent da API
  const percent = target > 0 ? Math.floor((after * 100) / target) : 100
  return (
    <div className="rounded-lg bg-muted/60 p-4">
      <p className="flex justify-between gap-4 text-sm font-medium">
        <span className="tabular-nums">Ficas com {fmt(fromCents(after))}</span>
        <span className="text-texto-destaque tabular-nums">{percent} %</span>
      </p>
      <Progress
        className="mt-2"
        value={Math.min(percent, 100)}
        getValueLabel={() => `${percent} %`}
        aria-label={`${goal.name} depois desta contribuição: ${percent} % do objetivo`}
      />
    </div>
  )
}
