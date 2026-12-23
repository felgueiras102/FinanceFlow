/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { onRequest } from '../../functions/api/[[path]]'

const env = { API_ORIGIN: 'https://api.example.test', PROXY_SECRET: 'segredo' }

afterEach(() => void vi.unstubAllGlobals())

function call(request: Request, bindings: Partial<typeof env> = env) {
  const upstream = vi.fn(
    async (_url: string, _init: RequestInit) => new Response('{}', { status: 201 }),
  )
  vi.stubGlobal('fetch', upstream)
  return { upstream, response: onRequest({ request, env: bindings }) }
}

test('forwards the request to the API, with the visitor address and the secret', async () => {
  const { upstream, response } = call(
    new Request('https://site.example.test/api/v1/auth/login?a=1', {
      method: 'POST',
      body: '{"email":"x"}',
      headers: { 'CF-Connecting-IP': '203.0.113.7', 'X-CSRF-Token': 'abc' },
    }),
  )

  expect((await response).status).toBe(201)
  const [url, init] = upstream.mock.calls[0]
  const headers = new Headers(init.headers)
  expect(url).toBe('https://api.example.test/api/v1/auth/login?a=1')
  expect(init.method).toBe('POST')
  expect(await new Response(init.body).text()).toBe('{"email":"x"}')
  expect(init.redirect).toBe('manual')
  expect(headers.get('X-Client-IP')).toBe('203.0.113.7')
  expect(headers.get('X-Proxy-Secret')).toBe('segredo')
  expect(headers.get('X-CSRF-Token')).toBe('abc')
})

test('a visitor cannot choose the address or the secret', async () => {
  const { upstream, response } = call(
    new Request('https://site.example.test/api/v1/me', {
      headers: {
        'X-Client-IP': '1.1.1.1',
        'X-Proxy-Secret': 'x',
        'CF-Connecting-IP': '203.0.113.7',
      },
    }),
  )
  await response

  const headers = new Headers(upstream.mock.calls[0][1].headers)
  expect(headers.get('X-Client-IP')).toBe('203.0.113.7')
  expect(headers.get('X-Proxy-Secret')).toBe('segredo')
})

test('says what is missing when the project is not configured', async () => {
  const { upstream, response } = call(new Request('https://site.example.test/api/v1/me'), {})

  expect((await response).status).toBe(503)
  expect(upstream).not.toHaveBeenCalled()
})

test('the Pages headers are the same as in production', () => {
  const read = (path: string) =>
    readFileSync(resolve(import.meta.dirname, '../../..', path), 'utf8')
  const production = [
    ...read('docker/prod/security-headers.conf').matchAll(/^add_header (\S+) "(.*)" always;$/gm),
  ]
  const pages = read('frontend/public/_headers').split(/^(?=\S)/m)[0]

  expect(production.length).toBeGreaterThan(0)
  expect(
    [...pages.matchAll(/^ {2}(\S+): (.*)$/gm)].map(([, name, value]) => [name, value]),
  ).toEqual(production.map(([, name, value]) => [name, value]))
})
