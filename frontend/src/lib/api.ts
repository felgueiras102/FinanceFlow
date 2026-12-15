export type Problem = {
  type?: string
  title: string
  status: number
  detail?: string
  instance?: string
  errors?: Record<string, string[]>
}

export class ApiError extends Error {
  readonly problem: Problem

  constructor(problem: Problem) {
    super(problem.detail ?? problem.title)
    this.name = 'ApiError'
    this.problem = problem
  }
}

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS']

let csrfToken: string | null = null
export const setCsrfToken = (token: string | null) => {
  csrfToken = token
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json, application/problem+json')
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
    const body = await res.json().catch(() => null)
    throw new ApiError({ title: res.statusText || 'Error', status: res.status, ...(body ?? {}) })
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}

export async function refreshCsrfToken(): Promise<void> {
  setCsrfToken(null)
  const { token } = await apiFetch<{ token: string }>('/auth/csrf')
  setCsrfToken(token)
}
