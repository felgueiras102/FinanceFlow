import { ErrorState, TableSkeleton } from './states'

type Query = { data: unknown; isError: boolean; isFetching: boolean; refetch: () => unknown }

/**
 * O que mostrar em vez de um formulário (ou de um total) enquanto faltam os dados de que precisa:
 * a carregar, ou o erro com "Tentar de novo". Null quando já chegaram todos. Sem isto, uma lista por
 * chegar parecia vazia ("ainda não tens contas"). `what` vem depois de "Não foi possível carregar".
 */
export function dataFallback(what: string, ...queries: Query[]) {
  const missing = queries.filter((q) => q.data === undefined)
  if (missing.length === 0) return null
  const failed = missing.filter((q) => q.isError && !q.isFetching)
  if (failed.length === 0) return <TableSkeleton rows={4} />
  return <ErrorState what={what} onRetry={() => failed.forEach((q) => void q.refetch())} />
}
