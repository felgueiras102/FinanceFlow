import { afterEach, expect, test, vi } from 'vitest'
import { ApiError, apiFetch, setCsrfToken } from './api'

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
