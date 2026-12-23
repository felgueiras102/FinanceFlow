import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'
import { invalidateLedger } from '@/lib/invalidate-ledger'
import type { Account } from './types'

type BankDetails = { institution?: string; iban?: string; cardLastDigits?: string }
type CreateAccountBody = Pick<Account, 'name' | 'type' | 'openingBalance' | 'openingDate'> &
  BankDetails & { creditLimit?: string }
/** creditLimit e os dados do banco: sem o campo não mudam; "" apaga. */
type UpdateAccountBody = Pick<Account, 'id' | 'name' | 'type'> &
  BankDetails & { creditLimit?: string }

export function useAccounts(includeArchived: boolean) {
  return useQuery({
    queryKey: ['accounts', { includeArchived }],
    queryFn: () => apiFetch<Account[]>(`/accounts?includeArchived=${includeArchived}`),
  })
}

/**
 * O saldo de todas as contas (arquivadas incluídas, como o saldo total do painel) no fim do dia
 * `asOf`. Com `asOf` null não pede nada.
 */
export function useTotalBalanceAsOf(asOf: string | null) {
  return useQuery({
    queryKey: ['accounts', { includeArchived: true, asOf }],
    queryFn: () => apiFetch<Account[]>(`/accounts?includeArchived=true&asOf=${asOf}`),
    enabled: asOf !== null,
    // null e não NaN quando falta um saldo: NaN !== NaN e o resultado parecia sempre novo
    select: totalOf,
  })
}

const totalOf = (accounts: Account[]) => {
  const total = accounts.reduce((sum, account) => sum + Number(account.balance), 0)
  return Number.isFinite(total) ? total : null
}

/**
 * O saldo total no fim de cada dia de `dates` (um pedido por data, com a mesma cache do
 * `useTotalBalanceAsOf`). `data` só chega quando todos chegaram.
 */
export function useTotalBalancesAsOf(dates: string[]) {
  return useQueries({
    queries: dates.map((asOf) => ({
      queryKey: ['accounts', { includeArchived: true, asOf }],
      queryFn: () => apiFetch<Account[]>(`/accounts?includeArchived=true&asOf=${asOf}`),
      select: totalOf,
    })),
    combine: (results) => ({
      data: results.every((r) => r.data !== undefined)
        ? results.map((r, i) => ({ date: dates[i], balance: r.data ?? null }))
        : undefined,
      isError: results.some((r) => r.isError),
      refetch: () => results.forEach((r) => r.isError && void r.refetch()),
    }),
  })
}

/**
 * Mostra o aviso e volta a pedir tudo o que depende das contas: os saldos e os nomes delas aparecem
 * também nas transações, no painel, nos relatórios, nos objetivos e nas recorrências.
 */
function useOnAccountSaved(message: string) {
  const qc = useQueryClient()
  return () => {
    toast.success(message)
    void invalidateLedger(qc)
    void qc.invalidateQueries({ queryKey: ['savings-goals'] })
    void qc.invalidateQueries({ queryKey: ['recurrence-rules'] })
    // a primeira conta, orçamento ou objetivo fixa a moeda base (canChangeBaseCurrency)
    void qc.invalidateQueries({ queryKey: ['me'] })
  }
}

export function useCreateAccount() {
  const onSuccess = useOnAccountSaved('Conta criada.')
  return useMutation({
    mutationFn: (body: CreateAccountBody) =>
      apiFetch<Account>('/accounts', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess,
  })
}

export function useUpdateAccount() {
  const onSuccess = useOnAccountSaved('Conta atualizada.')
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateAccountBody) =>
      apiFetch<Account>(`/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess,
  })
}

/** As recorrências que ficaram em pausa ao arquivar continuam em pausa. */
export function useUnarchiveAccount() {
  const onSuccess = useOnAccountSaved('Conta reativada.')
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/accounts/${id}/unarchive`, { method: 'POST' }),
    onSuccess,
    onError: () => toast.error('Não foi possível reativar a conta. Tenta novamente.'),
  })
}

export function useArchiveAccount() {
  const onSuccess = useOnAccountSaved('Conta arquivada.')
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/accounts/${id}/archive`, { method: 'POST' }),
    onSuccess,
    onError: () => toast.error('Não foi possível arquivar a conta. Tenta novamente.'),
  })
}
