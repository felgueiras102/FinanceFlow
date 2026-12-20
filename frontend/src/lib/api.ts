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

  constructor(problem: Problem) {
    super(problem.detail ?? problem.title)
    this.name = 'ApiError'
    this.problem = problem
  }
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

/** O pedido com cookies e CSRF; uma resposta de erro passa a ApiError (Problem Details). */
async function request(path: string, init: RequestInit, accept: string): Promise<Response> {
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
    throw new ApiError({ title: res.statusText || 'Error', status: res.status, ...(body ?? {}) })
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
