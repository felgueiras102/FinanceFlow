import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError } from './api'
import { expireSession } from './session-expiry'

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: ApiError
  }
}

/**
 * O cliente da app. Um 401 em qualquer pedido (leitura ou gravação) passa pelo `expireSession`,
 * que usa `goTo` para levar ao login. Os testes criam o seu com um `goTo` falso.
 */
export function createQueryClient(goTo: (to: string) => void): QueryClient {
  const onError = (error: unknown) => {
    expireSession(client, error, goTo)
  }
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 30_000, // 30 s sem voltar a pedir os mesmos dados
        refetchOnWindowFocus: false,
        // erros 4xx não melhoram com nova tentativa; 5xx e rede tentam mais 2 vezes
        retry: (failureCount, error) =>
          !(
            error instanceof ApiError &&
            error.problem.status >= 400 &&
            error.problem.status < 500
          ) && failureCount < 2,
      },
      mutations: { retry: false },
    },
  })
  return client
}

// O main.tsx liga isto ao router: importá-lo aqui faria um ciclo com as páginas.
let navigate: (to: string) => void = (to) => window.location.assign(to)

/** Como navegar quando a sessão termina a meio. */
export function onSessionExpired(next: (to: string) => void) {
  navigate = next
}

export const queryClient = createQueryClient((to) => navigate(to))
