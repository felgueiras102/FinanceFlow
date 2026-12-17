import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'
import type { Account } from './types'

type CreateAccountBody = Pick<Account, 'name' | 'type' | 'openingBalance' | 'openingDate'> & {
  creditLimit?: string
}
/** creditLimit: sem o campo não muda; "" apaga o limite. */
type UpdateAccountBody = Pick<Account, 'id' | 'name' | 'type'> & { creditLimit?: string }

export function useAccounts(includeArchived: boolean) {
  return useQuery({
    queryKey: ['accounts', { includeArchived }],
    queryFn: () => apiFetch<Account[]>(`/accounts?includeArchived=${includeArchived}`),
  })
}

/** Mostra o aviso e volta a pedir as listas de contas, com e sem arquivadas. */
function useOnAccountSaved(message: string) {
  const qc = useQueryClient()
  return () => {
    toast.success(message)
    void qc.invalidateQueries({ queryKey: ['accounts'] })
  }
}

export function useCreateAccount() {
  const onSuccess = useOnAccountSaved('Conta criada')
  return useMutation({
    mutationFn: (body: CreateAccountBody) =>
      apiFetch<Account>('/accounts', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess,
  })
}

export function useUpdateAccount() {
  const onSuccess = useOnAccountSaved('Conta atualizada')
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateAccountBody) =>
      apiFetch<Account>(`/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess,
  })
}

export function useArchiveAccount() {
  const onSuccess = useOnAccountSaved('Conta arquivada')
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/accounts/${id}/archive`, { method: 'POST' }),
    onSuccess,
    onError: () => toast.error('Não foi possível arquivar a conta. Tenta novamente.'),
  })
}
