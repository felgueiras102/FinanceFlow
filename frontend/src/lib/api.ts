export type Problem = {
  type?: string
  title: string
  status: number
  detail?: string
  instance?: string
  errors?: Record<string, string[]>
  /** Estável (ex.: EMAIL_NOT_VERIFIED, CSRF_INVALID, FILE_BINARY): preferir ao texto em inglês. */
  code?: string
}

export class ApiError extends Error {
  readonly problem: Problem
  /** Segundos do cabeçalho Retry-After (num 429), quando a API o manda. */
  readonly retryAfter?: number

  constructor(problem: Problem, retryAfter?: number) {
    super(problem.detail ?? problem.title)
    this.name = 'ApiError'
    this.problem = problem
    this.retryAfter = retryAfter
  }
}

/** `Retry-After` em segundos ("120") ou como data HTTP → segundos a esperar. */
export function parseRetryAfter(header: string | null, now = Date.now()): number | undefined {
  if (!header) return undefined
  const value = header.trim()
  if (/^\d+$/.test(value)) return Number(value) || undefined
  const at = Date.parse(value)
  if (Number.isNaN(at)) return undefined
  const seconds = Math.ceil((at - now) / 1000)
  return seconds > 0 ? seconds : undefined
}

/** O que dizer a quem tem de esperar antes de tentar outra vez. */
export function waitText(seconds: number | undefined): string {
  if (!seconds) return 'Espera alguns minutos e tenta outra vez.'
  const minutes = Math.ceil(seconds / 60)
  return `Podes tentar outra vez dentro de ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`
}

/** O `code` do Problem Details, quando o erro veio da API. */
export const problemCode = (error: unknown) =>
  error instanceof ApiError ? error.problem.code : undefined

/** O token CSRF já não vale (ex.: a sessão mudou noutro separador). */
export const SESSION_EXPIRED = 'A tua sessão expirou. Recarrega a página e tenta de novo.'

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS']

let csrfToken: string | null = null
export const setCsrfToken = (token: string | null) => {
  csrfToken = token
}

/** De quem são os dados que a app mostra (o useSession atualiza-o), ou null sem sessão. */
let sessionUser: string | null = null
export const setSessionUser = (id: string | null) => {
  sessionUser = id
}

/** Um token novo; pedidos que falham ao mesmo tempo esperam todos pelo mesmo. */
let renewing: Promise<void> | null = null
const renewCsrfToken = () =>
  (renewing ??= refreshCsrfToken().finally(() => {
    renewing = null
  }))

/**
 * O pedido. A API verifica o CSRF antes da sessão: com a sessão terminada, ou com um login noutro
 * separador, uma gravação dá 403 CSRF_INVALID. Esse pedido não chegou a ser processado, por isso
 * repete-se uma vez com um token novo; sem sessão, a repetição já dá o 401 verdadeiro.
 *
 * Se entretanto outra pessoa entrou noutro separador, não se repete: gravava na conta dela.
 */
async function request(path: string, init: RequestInit, accept: string): Promise<Response> {
  try {
    return await send(path, init, accept)
  } catch (error) {
    if (problemCode(error) !== 'CSRF_INVALID') throw error
    try {
      await renewCsrfToken()
    } catch {
      throw error
    }
    await assertSameUser()
    return send(path, init, accept)
  }
}

/** Com a sessão de outra pessoa, o mesmo 401 de uma sessão terminada: a app volta ao login. */
async function assertSameUser() {
  if (sessionUser === null) return
  const me = (await (await send('/me', {}, 'application/json')).json()) as { id: string }
  if (me.id !== sessionUser) throw new ApiError({ title: 'Unauthorized', status: 401 })
}

/** Um envio com cookies e CSRF; uma resposta de erro passa a ApiError (Problem Details). */
async function send(path: string, init: RequestInit, accept: string): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers = new Headers(init.headers)
  headers.set('Accept', accept)
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (!SAFE_METHODS.includes(method) && csrfToken) headers.set('X-CSRF-Token', csrfToken)

  let res: Response
  try {
    res = await fetch(`/api/v1${path}`, { ...init, method, headers, credentials: 'include' })
  } catch {
    throw new ApiError({
      title: 'Network error',
      status: 0,
      detail: 'Não foi possível contactar a API.',
    })
  }

  if (!res.ok) {
    // o Nginx responde em HTML (ex.: 413), e aí fica só o estado
    const body = await res.json().catch(() => null)
    throw new ApiError(
      { title: res.statusText || 'Error', status: res.status, ...(body ?? {}) },
      parseRetryAfter(res.headers.get('Retry-After')),
    )
  }
  return res
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await request(path, init, 'application/json, application/problem+json')
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}

/** `attachment; filename*=UTF-8''a%20b.zip` ou `filename="a.zip"` → o nome do ficheiro. */
export function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null
  const encoded = /filename\*\s*=\s*utf-8''([^;]+)/i.exec(header)
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim())
    } catch {
      /* mal codificado: fica o filename simples */
    }
  }
  const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(header)
  const name = (plain?.[1] ?? plain?.[2] ?? '').trim()
  return name || null
}

/**
 * Descarrega um ficheiro da API (o apiFetch lê sempre JSON). Usa o mesmo CSRF e os mesmos erros;
 * o nome vem do Content-Disposition. Devolve o nome com que foi guardado.
 */
export async function apiDownload(
  path: string,
  init: RequestInit = {},
  fallbackName = 'download',
): Promise<string> {
  const res = await request(path, init, '*/*')
  const blob = await res.blob()
  const filename = filenameFromDisposition(res.headers.get('Content-Disposition')) ?? fallbackName

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  // liberta a memória depois de o browser ter tido tempo de começar a descarregar
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return filename
}

export async function refreshCsrfToken(): Promise<void> {
  setCsrfToken(null)
  const { token } = await apiFetch<{ token: string }>('/auth/csrf')
  setCsrfToken(token)
}
