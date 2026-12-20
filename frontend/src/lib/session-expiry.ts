import type { QueryClient } from '@tanstack/react-query'
import { endSession } from '@/features/auth/useSession'
import { ApiError } from './api'

const FROM_KEY = 'expired-from'

/** O endereço do login quando a sessão terminou: mostra a explicação. */
export const EXPIRED_LOGIN = '/login?expired=1'

/**
 * Um 401 num pedido feito com sessão quer dizer que ela terminou: guarda onde a pessoa estava,
 * apaga da memória os dados dela e leva-a ao login. Devolve se tratou o erro.
 *
 * Sem `me` em cache a pessoa nunca entrou (ex.: palavra-passe errada no login): não faz nada.
 * Com vários pedidos a falhar ao mesmo tempo, só o primeiro encontra `me`; os outros saem aqui.
 */
export function expireSession(
  qc: QueryClient,
  error: unknown,
  goTo: (to: string) => void,
): boolean {
  if (!(error instanceof ApiError) || error.problem.status !== 401) return false
  if (qc.getQueryData(['me']) == null) return false

  sessionStorage.setItem(FROM_KEY, window.location.pathname + window.location.search)
  // limpa a cache já aqui (síncrono); o endSession também pede um token CSRF novo
  qc.clear()
  qc.setQueryData(['me'], null)
  void endSession(qc)
  goTo(EXPIRED_LOGIN)
  return true
}

/**
 * Para onde ir depois de entrar outra vez: a página guardada quando a sessão terminou, ou `fallback`.
 * Só aceita caminhos desta aplicação: `//outro-site.com` começa por "/" mas é um endereço externo.
 */
export function returnPath(fallback = '/'): string {
  const from = sessionStorage.getItem(FROM_KEY)
  sessionStorage.removeItem(FROM_KEY)
  const safe = (path: string | null | undefined): path is string =>
    !!path && /^\/(?![/\\])/.test(path)
  if (safe(from)) return from
  return safe(fallback) ? fallback : '/'
}
