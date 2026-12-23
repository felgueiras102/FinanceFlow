import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Me } from '@/features/auth/useSession'
import { apiFetch } from '@/lib/api'

export type SettingsValues = Pick<Me, 'locale' | 'timezone' | 'baseCurrency'>

/**
 * Grava só o que mudou: com a moeda sempre incluída, a API recusaria mudar o idioma a quem já
 * tem contas. A resposta substitui a sessão em cache, e com ela os formatos de toda a app.
 */
export function useUpdateSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (changes: Partial<SettingsValues>) =>
      apiFetch<Me>('/me', { method: 'PATCH', body: JSON.stringify(changes) }),
    onSuccess: async (me, changes) => {
      qc.setQueryData(['me'], me)
      toast.success('Definições guardadas.')
      // o fuso muda o que é "hoje" e "este mês", que a API calcula, e a moeda base vem em quase
      // todas as respostas: volta a pedir o resto
      if (changes.timezone || changes.baseCurrency)
        await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
    },
  })
}
