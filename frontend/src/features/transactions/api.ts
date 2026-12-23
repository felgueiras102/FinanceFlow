import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { translateProblem } from '@/features/auth/api-messages'
import { apiFetch } from '@/lib/api'
import { invalidateLedger } from '@/lib/invalidate-ledger'
import type { Transaction, TransactionFilters, TransactionPage } from './types'

type CreateTransactionBody = Pick<
  Transaction,
  'type' | 'accountId' | 'amount' | 'date' | 'description'
> & { categoryId: string }
/** Só os campos que mudaram. */
export type TransactionChanges = Partial<
  Pick<CreateTransactionBody, 'amount' | 'date' | 'description' | 'categoryId'>
>

/** Tira os vazios, para o endereço não levar "accountId=undefined". */
export const clean = (values: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(values)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => [k, String(v)]),
  )

export const useTransactions = (filters: TransactionFilters) =>
  useQuery({
    queryKey: ['transactions', filters],
    queryFn: () =>
      apiFetch<TransactionPage<Transaction>>(
        `/transactions?${new URLSearchParams(clean(filters))}`,
      ),
    placeholderData: keepPreviousData, // não pisca ao paginar
  })

function useOnLedgerChanged(message: string) {
  const qc = useQueryClient()
  return () => {
    toast.success(message)
    void invalidateLedger(qc)
  }
}

/** `quiet` tira o aviso, para quem mostra um só no fim de vários pedidos (#87). Não vai para a API. */
export function useCreateTransaction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ quiet: _quiet, ...body }: CreateTransactionBody & { quiet?: boolean }) =>
      apiFetch<Transaction>('/transactions', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (_transaction, { quiet }) => {
      if (!quiet) toast.success('Transação guardada.')
      void invalidateLedger(qc)
    },
  })
}

export function useUpdateTransaction() {
  const onSuccess = useOnLedgerChanged('Transação atualizada.')
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: TransactionChanges }) =>
      apiFetch<Transaction>(`/transactions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      }),
    onSuccess,
  })
}

export function useReverseTransaction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: string; accountName?: string }) =>
      apiFetch<Transaction>(`/transactions/${id}/reversal`, { method: 'POST' }),
    onSuccess: (_reversal, { accountName }) => {
      toast.success(
        `Transação estornada.${accountName ? ` O saldo da ${accountName} foi atualizado.` : ''}`,
      )
      void invalidateLedger(qc)
    },
    onError: (e) => {
      if (e.problem.status !== 409) {
        return void toast.error(translateProblem(e.problem) ?? 'Algo correu mal. Tenta novamente.')
      }
      // estornada noutro separador: a lista que se está a ver já não é a atual
      toast.error('Esta transação já tinha sido estornada.')
      void invalidateLedger(qc)
    },
  })
}
