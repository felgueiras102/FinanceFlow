import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { dataFallback } from '@/components/data-fallback'
import { LockedField } from '@/components/LockedField'
import { SegmentedRadio } from '@/components/SegmentedRadio'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SelectItem } from '@/components/ui/select'
import { useAccounts } from '@/features/accounts/api'
import { Notice } from '@/features/auth/Notice'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { useCategories } from '@/features/categories/api'
import { CategoryOptions } from '@/features/categories/CategoryOptions'
import { ENTRY_KIND_OPTIONS } from '@/features/transactions/types'
import {
  amountExample,
  amountInput,
  currencySymbol,
  numericDate,
  shortDate,
  today as todayIn,
} from '@/lib/format'
import { useFormat } from '@/lib/useFormat'
import { useCreateRule, useUpdateRule } from './api'
import { describeRule } from './describeRule'
import { previewOccurrences } from './previewOccurrences'
import { ruleSchema, toChanges, toPayload, type RuleFormValues } from './schema'
import {
  FREQUENCIES,
  FREQUENCY_LABEL,
  intervalUnit,
  usesDayOfMonth,
  type RecurrenceRule,
} from './types'

export const DAY_HELP = 'Nos meses com menos dias, usa o último dia do mês.'

type Props = {
  /** Sem ela, cria uma regra nova. */
  rule?: RecurrenceRule
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: (event: Event) => void
}

export function RuleFormDialog({ rule, open, onOpenChange, onCloseAutoFocus }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Sem descrição: cada campo tem a sua ajuda.
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
        className="p-6 sm:max-w-135"
      >
        <DialogHeader>
          <DialogTitle className="text-xl">
            {rule ? 'Editar recorrência' : 'Nova recorrência'}
          </DialogTitle>
        </DialogHeader>
        {/* o conteúdo só existe com o diálogo aberto: cada abertura começa um formulário novo */}
        <RuleFormBody key={rule?.id ?? 'new'} rule={rule} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

type FormProps = { rule?: RecurrenceRule; onDone: () => void }

/** O formulário só aparece com as contas e as categorias: sem elas, as listas pareciam vazias. */
function RuleFormBody(props: FormProps) {
  const fallback = dataFallback('as contas e as categorias', useAccounts(true), useCategories(true))
  return fallback ?? <RuleForm {...props} />
}

function RuleForm({ rule, onDone }: FormProps) {
  const { locale, currency, timeZone } = useFormat()
  const today = todayIn(timeZone)
  // com as arquivadas, como nas transações: a cache é a mesma
  const accounts = (useAccounts(true).data ?? []).filter((a) => !a.archived)
  const allCategories = useCategories(true).data ?? []
  const create = useCreateRule()
  const update = useUpdateRule()
  const editing = !!rule

  const form = useForm<RuleFormValues>({
    resolver: zodResolver(ruleSchema(locale)),
    defaultValues: rule
      ? {
          type: rule.type,
          accountId: rule.accountId,
          categoryId: rule.categoryId,
          amount: amountInput(rule.amount, locale),
          description: rule.description,
          frequency: rule.frequency,
          intervalCount: rule.intervalCount,
          dayOfMonth: rule.dayOfMonth ?? undefined,
          startDate: rule.startDate,
          endDate: rule.endDate ?? undefined,
        }
      : {
          type: 'EXPENSE',
          accountId: '',
          categoryId: '',
          amount: '',
          description: '',
          frequency: 'MONTHLY',
          intervalCount: 1,
          // começar hoje evita gerar ocorrências em atraso sem querer
          startDate: today,
        },
  })
  const [type, frequency, intervalCount, dayOfMonth, startDate, endDate] = useWatch({
    control: form.control,
    name: ['type', 'frequency', 'intervalCount', 'dayOfMonth', 'startDate', 'endDate'],
  })
  // a única conta ativa vem já escolhida (as contas podem chegar depois de o formulário abrir)
  const onlyAccount = accounts.length === 1 ? accounts[0].id : undefined
  useEffect(() => {
    if (!editing && onlyAccount && !form.getValues('accountId')) {
      form.setValue('accountId', onlyAccount)
    }
  }, [editing, onlyAccount, form])
  const categories = allCategories.filter(
    (c) => c.kind === type && (!c.archived || c.id === rule?.categoryId),
  )
  const showDay = usesDayOfMonth(frequency)

  const submit = form.handleSubmit(async (values) => {
    try {
      if (rule) {
        const changes = toChanges(rule, values, locale)
        if (Object.keys(changes).length > 0) await update.mutateAsync({ id: rule.id, changes })
      } else {
        await create.mutateAsync(toPayload(values, locale))
      }
      onDone()
    } catch (e) {
      applyApiErrors(form, e, undefined, { dateField: 'startDate' })
    }
  })

  const { errors, isSubmitting } = form.formState
  const dayError = form.getFieldState('dayOfMonth', form.formState).error

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {errors.root && <Notice tone="error">{errors.root.message}</Notice>}
      <SegmentedRadio
        label="Tipo"
        options={ENTRY_KIND_OPTIONS}
        value={type}
        disabled={editing}
        onValueChange={(next) => {
          form.setValue('type', next)
          // a categoria escolhida é do outro tipo
          form.setValue('categoryId', '')
        }}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField form={form} name="description" label="Descrição" autoComplete="off" />
        <TextField
          form={form}
          name="amount"
          label="Montante"
          placeholder={amountExample(0, locale)}
          inputMode="decimal"
          autoComplete="off"
          suffix={currencySymbol(currency, locale)}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {rule ? (
          <LockedField
            id="accountId"
            label="Conta"
            value={rule.accountName}
            help="A conta não se muda."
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
        >
          <CategoryOptions categories={categories} />
        </SelectField>
      </div>

      {rule ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <LockedField
            id="frequency"
            label="Frequência"
            value={describeRule(rule)}
            help="Para a mudar, pausa esta regra e cria outra."
          />
          <LockedField
            id="startDate"
            label="Começa em"
            value={numericDate(rule.startDate, locale)}
            help="O início não se muda."
          />
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className={showDay ? 'grid gap-4 sm:grid-cols-3' : 'grid gap-4 sm:grid-cols-2'}>
            <SelectField form={form} name="frequency" label="Frequência">
              {FREQUENCIES.map((f) => (
                <SelectItem key={f} value={f}>
                  {FREQUENCY_LABEL[f]}
                </SelectItem>
              ))}
            </SelectField>
            <TextField
              form={form}
              name="intervalCount"
              label="Repetir a cada"
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              suffix={intervalUnit(frequency, intervalCount)}
              registerOptions={{ valueAsNumber: true }}
            />
            {showDay && (
              <TextField
                form={form}
                name="dayOfMonth"
                label="Dia do mês"
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                placeholder={startDate?.slice(8, 10).replace(/^0/, '')}
                // a ajuda está a toda a largura, por baixo da grelha
                aria-describedby={dayError ? 'dayOfMonth-message day-help' : 'day-help'}
                registerOptions={{
                  setValueAs: (v: unknown) => (v === '' || v == null ? undefined : Number(v)),
                }}
              />
            )}
          </div>
          {showDay && (
            <p id="day-help" className="text-xs text-muted-foreground">
              {DAY_HELP}
            </p>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {!rule && <TextField form={form} name="startDate" label="Começa em" type="date" />}
        <TextField
          form={form}
          name="endDate"
          label="Termina em"
          type="date"
          help="Vazio = sem fim"
          registerOptions={{ setValueAs: (v: unknown) => (v ? v : undefined) }}
        />
      </div>

      <Preview
        values={{ frequency, intervalCount, dayOfMonth, startDate, endDate }}
        // numa regra que já corre, o que interessa é o que vem a seguir
        from={rule ? today : undefined}
        locale={locale}
        today={today}
      />

      <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {editing ? 'Guardar' : 'Criar recorrência'}
        </Button>
      </DialogFooter>
    </form>
  )
}

type PreviewProps = {
  values: Pick<
    Partial<RuleFormValues>,
    'frequency' | 'intervalCount' | 'dayOfMonth' | 'startDate' | 'endDate'
  >
  from?: string
  locale: string
  today: string
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const isDate = (v: unknown): v is string => typeof v === 'string' && ISO_DATE.test(v)

/** As próximas 3 datas, calculadas como no backend, para se perceber a regra antes de a gravar. */
function Preview({ values: v, from, locale, today }: PreviewProps) {
  const day = v.frequency && usesDayOfMonth(v.frequency) ? v.dayOfMonth : undefined
  const valid =
    v.frequency &&
    Number.isInteger(v.intervalCount) &&
    v.intervalCount! >= 1 &&
    v.intervalCount! <= 365 &&
    isDate(v.startDate) &&
    (day === undefined || (Number.isInteger(day) && day >= 1 && day <= 31)) &&
    (!v.endDate || isDate(v.endDate))
  const dates = valid
    ? previewOccurrences(
        {
          frequency: v.frequency!,
          intervalCount: v.intervalCount!,
          dayOfMonth: day,
          startDate: v.startDate!,
          endDate: v.endDate,
        },
        3,
        from,
      )
    : []

  return (
    <div aria-live="polite" className="space-y-2 rounded-lg bg-muted/50 p-3">
      <p className="text-xs text-muted-foreground">Próximas 3 datas</p>
      {!valid ? (
        <p className="text-sm text-muted-foreground">Preenche a frequência e o início</p>
      ) : dates.length === 0 ? (
        <p className="text-sm text-muted-foreground">Não há mais datas antes do fim.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {dates.map((d) => (
            <li
              key={d}
              className="rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground tabular-nums"
            >
              {shortDate(d, locale, true)}
              {d === today && <span className="sr-only"> (hoje)</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
