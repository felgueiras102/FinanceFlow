import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Page } from '@/features/transactions/types'
import { apiFetch } from '@/lib/api'
import { invalidateLedger } from '@/lib/invalidate-ledger'
import type { Transfer } from './types'

export type CreateTransferBody = Pick<
  Transfer,
  'fromAccountId' | 'toAccountId' | 'amount' | 'date' | 'description'
>
/** Só o que mudou. As contas não se trocam: estorna-se e cria-se outra. */
export type TransferChanges = Partial<Pick<Transfer, 'amount' | 'date' | 'description'>>

export const useTransfers = (page: number, limit = 25) =>
  useQuery({
    queryKey: ['transfers', { page, limit }],
    queryFn: () => apiFetch<Page<Transfer>>(`/transfers?page=${page}&limit=${limit}`),
    placeholderData: keepPreviousData, // não pisca ao paginar
  })

/** Uma transferência muda os saldos das contas e as transações: volta a pedir tudo. */
function useOnLedgerChanged(message: string) {
  const qc = useQueryClient()
  return () => {
    toast.success(message)
    void invalidateLedger(qc)
  }
}

export function useCreateTransfer() {
  const onSuccess = useOnLedgerChanged('Transferência criada')
  return useMutation({
    mutationFn: (body: CreateTransferBody) =>
      apiFetch<Transfer>('/transfers', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess,
  })
}

export function useUpdateTransfer() {
  const onSuccess = useOnLedgerChanged('Transferência atualizada')
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: TransferChanges }) =>
      apiFetch<Transfer>(`/transfers/${id}`, { method: 'PATCH', body: JSON.stringify(changes) }),
    onSuccess,
  })
}

export function useReverseTransfer() {
  const qc = useQueryClient()
  const onSuccess = useOnLedgerChanged('Transferência estornada')
  return useMutation({
    mutationFn: (id: string) => apiFetch<Transfer>(`/transfers/${id}/reversal`, { method: 'POST' }),
    onSuccess,
    onError: (e) => {
      if (e.problem.status !== 409) return void toast.error(e.message)
      // estornada noutro separador: a lista que se está a ver já não é a atual
      toast.error('Esta transferência já tinha sido estornada.')
      void invalidateLedger(qc)
    },
  })
}
