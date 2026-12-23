import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query'
import { apiFetch, ApiError, refreshCsrfToken, setSessionUser } from '@/lib/api'

export type Me = {
  id: string
  email: string
  /** Opcional: para cumprimentar e para as iniciais do avatar. */
  name: string | null
  emailVerified: boolean
  timezone: string
  locale: string
  baseCurrency: string
  createdAt: string
  /** Falso quando já há contas, transações, orçamentos ou objetivos: a moeda base fica fixa. */
  canChangeBaseCurrency: boolean
}

const sessionQuery = queryOptions({
  queryKey: ['me'],
  queryFn: () =>
    apiFetch<Me>('/me')
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.problem.status === 401) return null
        throw e
      })
      .then((me) => {
        setSessionUser(me?.id ?? null)
        return me
      }),
  staleTime: 5 * 60_000,
  retry: false,
})

export function useSession() {
  return useQuery(sessionQuery)
}

/** Depois do login: token CSRF novo (o login apaga o anterior) e utilizador em cache. */
export async function startSession(qc: QueryClient) {
  await refreshCsrfToken()
  // fetchQuery e não invalidateQueries: sem componentes a usar ['me'], a invalidação não volta a
  // pedir os dados e o RequireAuth veria o null antigo e devolvia o utilizador ao login.
  await qc.fetchQuery({ ...sessionQuery, staleTime: 0 })
}

/** Depois de a API terminar a sessão: não deixa em cache dados do utilizador anterior. */
export async function endSession(qc: QueryClient) {
  qc.clear()
  qc.setQueryData(sessionQuery.queryKey, null)
  setSessionUser(null)
  await refreshCsrfToken().catch(() => {
    /* a sessão já terminou; o próximo login pede outro token */
  })
}
