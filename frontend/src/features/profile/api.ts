import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Me } from '@/features/auth/useSession'
import { apiFetch } from '@/lib/api'

export type Session = {
  id: string
  /** Um resumo: "Chrome em Windows". */
  userAgent: string
  createdAt: string
  lastSeenAt: string
  /** A sessão deste browser. */
  current: boolean
}

// Começa por "me": invalidar ['me'] também volta a pedir as sessões.
const SESSIONS = ['me', 'sessions'] as const

export const useSessions = () =>
  useQuery({ queryKey: SESSIONS, queryFn: () => apiFetch<Session[]>('/me/sessions') })

export function useEndSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/me/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => toast.success('Sessão terminada.'),
    onError: (e) => {
      // um 404 quer dizer que já tinha terminado: a lista volta a ser pedida de qualquer forma
      if (e.problem.status !== 404)
        toast.error('Não foi possível terminar a sessão. Tenta de novo.')
    },
    onSettled: () => qc.invalidateQueries({ queryKey: SESSIONS }),
  })
}

export const useResendVerification = () =>
  useMutation({
    mutationFn: () => apiFetch<void>('/auth/verify-email/resend', { method: 'POST' }),
  })

export const useRequestPasswordLink = () =>
  useMutation({
    mutationFn: (email: string) =>
      apiFetch<void>('/auth/password-reset/request', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
  })

/** "" apaga o nome. A resposta substitui a sessão em cache (o nome aparece no menu e no painel). */
export function useUpdateName() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (name: string) =>
      apiFetch<Me>('/me', { method: 'PATCH', body: JSON.stringify({ name }) }),
    onSuccess: (me) => {
      qc.setQueryData(['me'], me)
      toast.success(me.name ? 'Nome guardado.' : 'Nome apagado.')
    },
  })
}
