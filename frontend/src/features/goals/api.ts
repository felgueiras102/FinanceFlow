import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiFetch, ApiError } from '@/lib/api'
import type { ContributionBody, CreateGoalBody, GoalChanges, SavingsGoal } from './types'

const KEY = ['savings-goals']

/** Os objetivos ativos e atingidos, pela ordem de criação. Os cancelados não vêm. */
export const useSavingsGoals = () =>
  useQuery({ queryKey: KEY, queryFn: () => apiFetch<SavingsGoal[]>('/savings-goals') })

/**
 * Mostra o aviso e volta a pedir os objetivos, as contas (o reservado e o disponível mudam, #48)
 * e o painel, que mostra os dois.
 */
function useOnGoalChanged(message: string) {
  const qc = useQueryClient()
  return () => {
    toast.success(message)
    // 'me': o primeiro objetivo fixa a moeda base (canChangeBaseCurrency)
    for (const key of [KEY, ['accounts'], ['dashboard'], ['me']]) {
      void qc.invalidateQueries({ queryKey: key })
    }
  }
}

/** Os erros da criação e da edição são mostrados por quem chama, dentro do diálogo. */
export function useCreateGoal() {
  const onSuccess = useOnGoalChanged('Objetivo criado.')
  return useMutation({
    mutationFn: (body: CreateGoalBody) =>
      apiFetch<SavingsGoal>('/savings-goals', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess,
  })
}

export function useUpdateGoal() {
  const onSuccess = useOnGoalChanged('Objetivo atualizado.')
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: GoalChanges }) =>
      apiFetch<SavingsGoal>(`/savings-goals/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      }),
    onSuccess,
  })
}

/**
 * "Apagar" na interface: a API cancela o objetivo (DELETE), guarda o histórico e as reservas
 * deixam de contar no disponível das contas.
 */
export function useCancelGoal() {
  const qc = useQueryClient()
  const onChanged = useOnGoalChanged('Objetivo apagado.')
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/savings-goals/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      // sai já da lista: o foco pode ir para "Novo objetivo" sem esperar pelo pedido seguinte
      qc.setQueryData<SavingsGoal[]>(KEY, (goals) => goals?.filter((g) => g.id !== id))
      onChanged()
    },
    onError: () => toast.error('Não foi possível apagar o objetivo. Tenta novamente.'),
  })
}

export function useContribute() {
  const onSuccess = useOnGoalChanged('Contribuição registada')
  return useMutation({
    mutationFn: ({ goalId, body }: { goalId: string; body: ContributionBody }) =>
      apiFetch<SavingsGoal>(`/savings-goals/${goalId}/contributions`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess,
  })
}

/** 409: o objetivo foi cancelado (ou deixou de aceitar contribuições) noutro separador. */
export const isGoalClosed = (e: unknown) => e instanceof ApiError && e.problem.status === 409
