import { afterEach, expect, test, vi } from 'vitest'
import {
  ApiError,
  apiDownload,
  apiFetch,
  filenameFromDisposition,
  parseRetryAfter,
  setCsrfToken,
  waitText,
} from './api'

const jsonResponse = (body: unknown, status = 200, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } })

afterEach(() => {
  vi.unstubAllGlobals()
  setCsrfToken(null)
})

test('prefixes /api/v1 and sends cookies', async () => {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ status: 'ok' }))
  vi.stubGlobal('fetch', fetchMock)

  await expect(apiFetch('/health')).resolves.toEqual({ status: 'ok' })
  expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/health')
  expect(fetchMock.mock.calls[0][1].credentials).toBe('include')
})

test('turns Problem Details into a typed ApiError', async () => {
  const problem = {
    title: 'Unprocessable Content',
    status: 422,
    errors: { email: ['Invalid email.'] },
  }
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(jsonResponse(problem, 422, 'application/problem+json')),
  )

  const error = await apiFetch('/anything', { method: 'POST', body: '{}' }).catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ApiError)
  expect((error as ApiError).problem.status).toBe(422)
  expect((error as ApiError).problem.errors?.email).toEqual(['Invalid email.'])
})

test('sends the CSRF header only on unsafe methods', async () => {
  const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse({})))
  vi.stubGlobal('fetch', fetchMock)
  setCsrfToken('test-token')

  await apiFetch('/anything')
  await apiFetch('/anything', { method: 'POST', body: '{}' })
  expect(new Headers(fetchMock.mock.calls[0][1].headers).has('X-CSRF-Token')).toBe(false)
  expect(new Headers(fetchMock.mock.calls[1][1].headers).get('X-CSRF-Token')).toBe('test-token')
})

test.each([
  ['attachment; filename=financeflow-export-2026-12-19.json', 'financeflow-export-2026-12-19.json'],
  ['attachment; filename="dados 2026.zip"', 'dados 2026.zip'],
  ["attachment; filename=x.zip; filename*=UTF-8''exporta%C3%A7%C3%A3o.zip", 'exportação.zip'],
  ['attachment', null],
  [null, null],
])('reads the file name from %s', (header, expected) => {
  expect(filenameFromDisposition(header)).toBe(expected)
})

test('apiDownload saves the body with the name from the API, sending the CSRF header', async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response('{"accounts":[]}', {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename=financeflow-export-2026-12-19.json',
      },
    }),
  )
  vi.stubGlobal('fetch', fetchMock)
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:export')
  const revokeObjectURL = vi.fn()
  // o jsdom não tem estes dois
  Object.assign(URL, { createObjectURL, revokeObjectURL })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    expect(this.download).toBe('financeflow-export-2026-12-19.json')
    expect(this.href).toBe('blob:export')
  })
  setCsrfToken('test-token')

  await expect(apiDownload('/me/export?format=json', { method: 'POST' })).resolves.toBe(
    'financeflow-export-2026-12-19.json',
  )
  expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/me/export?format=json')
  expect(new Headers(fetchMock.mock.calls[0][1].headers).get('X-CSRF-Token')).toBe('test-token')
  expect(click).toHaveBeenCalledOnce()
  expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob)
  expect(document.querySelector('a[download]')).toBeNull() // o link temporário já saiu
  click.mockRestore()
})

test('apiDownload turns an error into an ApiError and downloads nothing', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ title: 'Too Many Requests', status: 429 }, 429, 'application/problem+json'),
      ),
  )
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click')

  const error = await apiDownload('/me/export', { method: 'POST' }).catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ApiError)
  expect((error as ApiError).problem.status).toBe(429)
  expect(click).not.toHaveBeenCalled()
  click.mockRestore()
})

test('a 429 keeps the Retry-After seconds', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ title: 'Too Many Requests', status: 429 }), {
        status: 429,
        headers: { 'Content-Type': 'application/problem+json', 'Retry-After': '840' },
      }),
    ),
  )
  const error = await apiFetch('/auth/login', { method: 'POST', body: '{}' }).catch(
    (e: unknown) => e,
  )
  expect((error as ApiError).retryAfter).toBe(840)
})

test.each([
  [null, undefined],
  ['', undefined],
  ['120', 120],
  ['0', undefined],
  ['Wed, 21 Oct 2026 07:28:30 GMT', 30],
  ['Wed, 21 Oct 2026 07:27:00 GMT', undefined],
  ['amanhã', undefined],
])('parseRetryAfter(%s) → %s', (header, expected) => {
  expect(parseRetryAfter(header, Date.parse('Wed, 21 Oct 2026 07:28:00 GMT'))).toBe(expected)
})

test.each([
  [undefined, 'Espera alguns minutos e tenta outra vez.'],
  [30, 'Podes tentar outra vez dentro de 1 minuto.'],
  [60, 'Podes tentar outra vez dentro de 1 minuto.'],
  [61, 'Podes tentar outra vez dentro de 2 minutos.'],
  [900, 'Podes tentar outra vez dentro de 15 minutos.'],
])('waitText(%s)', (seconds, text) => {
  expect(waitText(seconds)).toBe(text)
})
