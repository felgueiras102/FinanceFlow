import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import type { Page } from '@/features/transactions/types'
import { translateProblem } from '@/features/auth/api-messages'
import { apiFetch } from '@/lib/api'
import { invalidateLedger } from '@/lib/invalidate-ledger'
import { useFormat } from '@/lib/useFormat'
import type { Transfer } from './types'

export type CreateTransferBody = Pick<
  Transfer,
  'fromAccountId' | 'toAccountId' | 'amount' | 'date' | 'description'
>
/** Só o que mudou. As contas não se trocam: estorna-se e cria-se outra. */
export type TransferChanges = Partial<Pick<Transfer, 'amount' | 'date' | 'description'>>

/** A API deixa de fora os estornos: a original já aparece como "Estornada". */
export type TransferQuery = {
  page: number
  limit?: number
  /** De ou para esta conta. */
  accountId?: string
  from?: string
  to?: string
}

export function useTransfers({ limit = 25, ...rest }: TransferQuery) {
  const query = { ...rest, limit }
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  return useQuery({
    queryKey: ['transfers', query],
    queryFn: () => apiFetch<Page<Transfer>>(`/transfers?${params}`),
    placeholderData: keepPreviousData, // não pisca ao paginar nem ao filtrar
  })
}

/** Uma transferência muda os saldos das contas e as transações: volta a pedir tudo. */
function useOnLedgerChanged(message: string) {
  const qc = useQueryClient()
  return () => {
    toast.success(message)
    void invalidateLedger(qc)
  }
}

export function useCreateTransfer() {
  const qc = useQueryClient()
  const { money } = useFormat()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return useMutation({
    mutationFn: (body: CreateTransferBody) =>
      apiFetch<Transfer>('/transfers', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: ({ amount, currency }) => {
      toast.success(`Transferência de ${money(amount, currency)} concluída.`, {
        // na própria lista não há nada para ir ver
        ...(pathname !== '/transfers' && {
          action: { label: 'Ver', onClick: () => void navigate('/transfers') },
        }),
      })
      void invalidateLedger(qc)
    },
  })
}

export function useUpdateTransfer() {
  const onSuccess = useOnLedgerChanged('Transferência atualizada.')
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: TransferChanges }) =>
      apiFetch<Transfer>(`/transfers/${id}`, { method: 'PATCH', body: JSON.stringify(changes) }),
    onSuccess,
  })
}

export function useReverseTransfer() {
  const qc = useQueryClient()
  const onSuccess = useOnLedgerChanged('Transferência estornada.')
  return useMutation({
    mutationFn: (id: string) => apiFetch<Transfer>(`/transfers/${id}/reversal`, { method: 'POST' }),
    onSuccess,
    onError: (e) => {
      if (e.problem.status !== 409) {
        return void toast.error(translateProblem(e.problem) ?? 'Algo correu mal. Tenta novamente.')
      }
      // estornada noutro separador: a lista que se está a ver já não é a atual
      toast.error('Esta transferência já tinha sido estornada.')
      void invalidateLedger(qc)
    },
  })
}
