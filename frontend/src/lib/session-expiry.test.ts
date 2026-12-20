import { beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from './api'
import { createQueryClient } from './query-client'
import { EXPIRED_LOGIN, expireSession, returnPath } from './session-expiry'

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  refreshCsrfToken: vi.fn().mockResolvedValue(undefined),
}))

const unauthorized = () => new ApiError({ title: 'Unauthorized', status: 401 })
const me = { id: 'u1', email: 'ana@example.test' }

beforeEach(() => {
  sessionStorage.clear()
  window.history.replaceState(null, '', '/reports?from=2026-01-01&to=2026-03-31')
})

test.each([
  ['/reports?from=2026-01-01', '/reports?from=2026-01-01'],
  ['/', '/'],
  ['//evil.test', '/'],
  ['/\\evil.test', '/'],
  ['https://evil.test', '/'],
  ['javascript:alert(1)', '/'],
])('returnPath(%s) → %s', (stored, expected) => {
  sessionStorage.setItem('expired-from', stored)
  expect(returnPath()).toBe(expected)
  expect(sessionStorage.getItem('expired-from')).toBeNull()
})

test('returnPath without a stored page uses the fallback, if it is a path of the app', () => {
  expect(returnPath('/goals')).toBe('/goals')
  expect(returnPath('//evil.test')).toBe('/')
})

test('a 401 with a session saves the page, forgets the data and goes to the login', () => {
  const goTo = vi.fn()
  const qc = createQueryClient(goTo)
  qc.setQueryData(['me'], me)
  qc.setQueryData(['accounts', true], [{ id: 'a1', name: 'Conta à ordem' }])

  expect(expireSession(qc, unauthorized(), goTo)).toBe(true)
  expect(goTo).toHaveBeenCalledExactlyOnceWith(EXPIRED_LOGIN)
  expect(qc.getQueryData(['accounts', true])).toBeUndefined()
  expect(qc.getQueryData(['me'])).toBeNull()
  expect(returnPath()).toBe('/reports?from=2026-01-01&to=2026-03-31')

  // os outros pedidos que falham ao mesmo tempo já não fazem nada
  expect(expireSession(qc, unauthorized(), goTo)).toBe(false)
  expect(goTo).toHaveBeenCalledOnce()
})

test.each([
  ['without a session (a wrong password in the login)', null, unauthorized()],
  ['for another error', me, new ApiError({ title: 'Server Error', status: 500 })],
  ['for an error that is not from the API', me, new Error('boom')],
])('does nothing %s', (_, session, error) => {
  const goTo = vi.fn()
  const qc = createQueryClient(goTo)
  qc.setQueryData(['me'], session)
  qc.setQueryData(['accounts', true], [])

  expect(expireSession(qc, error, goTo)).toBe(false)
  expect(goTo).not.toHaveBeenCalled()
  expect(qc.getQueryData(['accounts', true])).toEqual([])
  expect(sessionStorage.getItem('expired-from')).toBeNull()
})

test('the query client sends any failed request with a 401 to the login', async () => {
  const goTo = vi.fn()
  const qc = createQueryClient(goTo)
  qc.setQueryData(['me'], me)

  await qc
    .fetchQuery({ queryKey: ['budgets'], queryFn: () => Promise.reject(unauthorized()) })
    .catch(() => {})
  expect(goTo).toHaveBeenCalledExactlyOnceWith(EXPIRED_LOGIN)
})
