import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './api'

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: ApiError
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000, // 30 s sem voltar a pedir os mesmos dados
      refetchOnWindowFocus: false,
      // erros 4xx não melhoram com nova tentativa; 5xx e rede tentam mais 2 vezes
      retry: (failureCount, error) =>
        !(error instanceof ApiError && error.problem.status >= 400 && error.problem.status < 500) &&
        failureCount < 2,
    },
    mutations: { retry: false },
  },
})
