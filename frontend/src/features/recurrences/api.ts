import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'
import type { RuleChanges, RulePayload } from './schema'
import type { RecurrenceRule } from './types'

const KEY = ['recurrence-rules']

/** Todas as regras, já ordenadas pela API (próxima ocorrência; as terminadas no fim). */
export const useRecurrenceRules = () =>
  useQuery({ queryKey: KEY, queryFn: () => apiFetch<RecurrenceRule[]>('/recurrence-rules') })

function useOnRuleSaved(message: string | null) {
  const qc = useQueryClient()
  return () => {
    if (message) toast.success(message)
    void qc.invalidateQueries({ queryKey: KEY })
  }
}

/**
 * Os erros ficam com quem chama (nos campos do formulário).
 * `silent` tira o aviso, para quem mostra um só no fim de vários pedidos (#87).
 */
export function useCreateRule({ silent = false } = {}) {
  const onSuccess = useOnRuleSaved(silent ? null : 'Recorrência criada')
  return useMutation({
    mutationFn: (body: RulePayload) =>
      apiFetch<RecurrenceRule>('/recurrence-rules', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess,
  })
}

export function useUpdateRule() {
  const onSuccess = useOnRuleSaved('Recorrência atualizada')
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: RuleChanges }) =>
      apiFetch<RecurrenceRule>(`/recurrence-rules/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      }),
    onSuccess,
  })
}

/** Pausar e retomar: um 409 quer dizer que a regra já mudou noutro separador. */
function useRuleTransition(action: 'pause' | 'resume', message: string) {
  const qc = useQueryClient()
  const onSuccess = useOnRuleSaved(message)
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<RecurrenceRule>(`/recurrence-rules/${id}/${action}`, { method: 'POST' }),
    onSuccess,
    onError: (e) => {
      if (e.problem.status !== 409) return void toast.error(e.message)
      toast.error('Esta recorrência já tinha mudado de estado.')
      void qc.invalidateQueries({ queryKey: KEY })
    },
  })
}

export const usePauseRule = () => useRuleTransition('pause', 'Recorrência pausada')
export const useResumeRule = () => useRuleTransition('resume', 'Recorrência retomada')
