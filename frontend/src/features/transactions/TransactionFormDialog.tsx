import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { SegmentedRadio } from '@/components/SegmentedRadio'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { Account } from '@/features/accounts/types'
import { Notice } from '@/features/auth/Notice'
import type { Category } from '@/features/categories/tree'
import { useCreateRule } from '@/features/recurrences/api'
import { monthlyFrom } from '@/features/recurrences/nextMonth'
import type { RulePayload } from '@/features/recurrences/schema'
import { TransferDialogBody } from '@/features/transfers/TransferDialog'
import { apiAmount } from '@/lib/amount-field'
import { dayMonth, today as todayIn } from '@/lib/format'
import { useFormat } from '@/lib/useFormat'
import { useCreateTransaction, useUpdateTransaction, type TransactionChanges } from './api'
import type { TransactionValues } from './schema'
import { ENTRY_OPTIONS, type EntryType } from './entry'
import { splitNote } from './note'
import { TransactionForm } from './TransactionForm'
import type { Transaction } from './types'

const REPEATS = 'Transação guardada. Repete-se todos os meses.'

type CreateBody = Omit<TransactionValues, 'repeatMonthly'>

/**
 * A regra que repete a transação todos os meses. Começa no mês seguinte (#87): se começasse na
 * data da transação, o gerador criava-a outra vez e a deste mês aparecia duas vezes.
 */
const monthlyRule = (t: CreateBody): RulePayload => ({
  type: t.type,
  accountId: t.accountId,
  categoryId: t.categoryId,
  amount: t.amount,
  description: t.description,
  frequency: 'MONTHLY',
  intervalCount: 1,
  ...monthlyFrom(t.date),
})

type Props = {
  /** Sem ela, cria uma transação nova. */
  transaction?: Transaction
  accounts: Account[]
  categories: Category[]
  /** Em vez do formulário, enquanto faltam as contas ou as categorias (ver o dataFallback). */
  fallback?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
}

export function TransactionFormDialog({
  transaction,
  accounts,
  categories,
  fallback,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: Props) {
  const { locale, timeZone, amountInput } = useFormat()
  const today = todayIn(timeZone)
  const create = useCreateTransaction()
  const update = useUpdateTransaction()
  // um só aviso no fim, em vez de um por pedido
  const createRule = useCreateRule({ silent: true })
  // Ao criar, o tipo "Transferência" troca para o formulário das transferências.
  const [entry, setEntry] = useState<EntryType>('EXPENSE')
  /** A transação foi guardada mas a regra não: o diálogo passa a só repetir a regra. */
  const [pendingRule, setPendingRule] = useState<RulePayload | null>(null)
  const changeOpen = (next: boolean) => {
    if (!next) {
      setEntry('EXPENSE') // cada abertura começa numa despesa
      setPendingRule(null)
    }
    onOpenChange(next)
  }
  const close = () => changeOpen(false)

  /** Devolve false se a regra falhar; a transação já existe nessa altura. */
  async function saveRule(rule: RulePayload) {
    try {
      await createRule.mutateAsync(rule)
    } catch {
      setPendingRule(rule)
      return false
    }
    toast.success(REPEATS)
    return true
  }

  async function retryRule() {
    if (!pendingRule) return
    if (await saveRule(pendingRule)) close()
    else toast.error('Não foi possível criar a recorrência. Tenta novamente.')
  }

  const defaultValues: Partial<TransactionValues> = transaction
    ? {
        type: transaction.type === 'INCOME' ? 'INCOME' : 'EXPENSE',
        accountId: transaction.accountId,
        categoryId: transaction.categoryId ?? '',
        amount: amountInput(transaction.amount),
        date: transaction.date,
        description: transaction.description,
      }
    : { date: today, ...(entry !== 'TRANSFER' && { type: entry }) }

  async function save({ repeatMonthly, ...values }: TransactionValues) {
    const body = { ...values, amount: apiAmount(values.amount, locale) }
    if (transaction) {
      const changes: TransactionChanges = {}
      for (const field of ['amount', 'date', 'categoryId', 'description'] as const) {
        if (body[field] !== transaction[field]) changes[field] = body[field]
      }
      if (Object.keys(changes).length > 0) {
        await update.mutateAsync({ id: transaction.id, changes })
      }
    } else {
      // se falhar, o erro vai para os campos do formulário
      await create.mutateAsync({ ...body, quiet: repeatMonthly })
      if (repeatMonthly && !(await saveRule(monthlyRule(body)))) return
    }
    close()
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        // Na criação não há descrição: cada campo tem a sua ajuda.
        {...(!transaction && { 'aria-describedby': undefined })}
        onCloseAutoFocus={onCloseAutoFocus}
        className="p-6 sm:max-w-135"
      >
        <DialogHeader>
          <DialogTitle className="text-xl">
            {transaction ? 'Editar transação' : 'Nova transação'}
          </DialogTitle>
          {transaction && (
            // "Pingo Doce · 12 de março": qual é a transação (Figma "Editar transação")
            <DialogDescription className="wrap-anywhere">
              {splitNote(transaction.description)[0] || 'Sem descrição'} ·{' '}
              {dayMonth(transaction.date, locale)}
            </DialogDescription>
          )}
        </DialogHeader>
        {pendingRule ? (
          <div className="space-y-4">
            <Notice tone="error" title="A transação ficou guardada, mas a recorrência não.">
              Tenta criar só a recorrência outra vez. A transação não volta a ser criada.
            </Notice>
            <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
              <Button type="button" variant="outline" onClick={close}>
                Fechar
              </Button>
              <Button
                type="button"
                disabled={createRule.isPending}
                onClick={() => void retryRule()}
              >
                Tentar criar a recorrência
              </Button>
            </DialogFooter>
          </div>
        ) : !transaction && entry === 'TRANSFER' ? (
          <TransferDialogBody
            onDone={close}
            typeSwitch={
              <SegmentedRadio<EntryType>
                label="Tipo"
                options={ENTRY_OPTIONS}
                value="TRANSFER"
                onValueChange={setEntry}
              />
            }
          />
        ) : fallback ? (
          fallback
        ) : transaction || accounts.some((a) => !a.archived) ? (
          <TransactionForm
            // um formulário novo ao voltar da transferência, já com o tipo escolhido
            key={entry}
            accounts={accounts}
            categories={categories}
            locale={locale}
            defaultValues={defaultValues}
            editing={!!transaction}
            onSubmit={save}
            onCancel={close}
            onPickTransfer={transaction ? undefined : () => setEntry('TRANSFER')}
            today={today}
          />
        ) : (
          <div className="space-y-4">
            <p className="text-muted-foreground">
              Cada transação pertence a uma conta, e ainda não tens nenhuma ativa.
            </p>
            <Button asChild>
              <Link to="/accounts">Ir para as contas</Link>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
