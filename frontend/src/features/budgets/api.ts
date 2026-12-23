import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'
import type { Budget } from './types'

type CreateBudgetBody = Pick<Budget, 'categoryId' | 'month' | 'limit'>
/** A API só aceita o limite: a categoria e o mês não mudam. */
type UpdateBudgetBody = Pick<Budget, 'id' | 'limit'>

export function useBudgets(month: string) {
  return useQuery({
    queryKey: ['budgets', month],
    queryFn: () => apiFetch<Budget[]>(`/budgets?month=${month}`),
  })
}

/** Mostra o aviso e volta a pedir os orçamentos de todos os meses (e o painel, que os mostra). */
function useOnBudgetSaved(message: string) {
  const qc = useQueryClient()
  return () => {
    toast.success(message)
    void qc.invalidateQueries({ queryKey: ['budgets'] })
    void qc.invalidateQueries({ queryKey: ['dashboard'] })
    // a primeira conta, orçamento ou objetivo fixa a moeda base (canChangeBaseCurrency)
    void qc.invalidateQueries({ queryKey: ['me'] })
  }
}

/** Os erros da criação e da edição são mostrados por quem chama, dentro do diálogo. */
export function useCreateBudget() {
  const onSuccess = useOnBudgetSaved('Orçamento criado.')
  return useMutation({
    mutationFn: (body: CreateBudgetBody) =>
      apiFetch<Budget>('/budgets', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess,
  })
}

export function useUpdateBudget() {
  const onSuccess = useOnBudgetSaved('Orçamento atualizado.')
  return useMutation({
    mutationFn: ({ id, limit }: UpdateBudgetBody) =>
      apiFetch<Budget>(`/budgets/${id}`, { method: 'PATCH', body: JSON.stringify({ limit }) }),
    onSuccess,
  })
}

export function useDeleteBudget() {
  const onSuccess = useOnBudgetSaved('Orçamento removido.')
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/budgets/${id}`, { method: 'DELETE' }),
    onSuccess,
    onError: () => toast.error('Não foi possível remover o orçamento. Tenta novamente.'),
  })
}
