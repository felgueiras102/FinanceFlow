import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const PASSWORD = 'uma-password-longa-123'
export const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025'

export const uniqueEmail = (prefix = 'e2e') =>
  `${prefix}+${Date.now()}-${Math.floor(Math.random() * 1e4)}@example.test`

/** O link de confirmação que a API mandou para `email`, lido na API do Mailpit. */
export async function getVerificationLink(
  request: APIRequestContext,
  email: string,
): Promise<string> {
  let id: string | undefined
  // o email pode demorar a chegar ao Mailpit
  await expect
    .poll(
      async () => {
        const res = await request.get(`${MAILPIT}/api/v1/search`, {
          params: { query: `to:"${email}"` },
        })
        id = (await res.json()).messages?.[0]?.ID
        return id
      },
      { timeout: 15_000 },
    )
    .toBeTruthy()
  const message = await (await request.get(`${MAILPIT}/api/v1/message/${id}`)).json()
  const link = (message.Text as string).match(/https?:\/\/\S+verify-email\S+/)?.[0]
  if (!link) throw new Error(`No verification link in the email to ${email}`)
  return link
}

export async function csrf(page: Page): Promise<string> {
  return (await (await page.request.get('/api/v1/auth/csrf')).json()).token
}

/** Regista, confirma o email (sem isso o login é recusado) e inicia sessão, tudo pela API (rápido). */
export async function newUser(page: Page) {
  const email = uniqueEmail()
  const register = await page.request.post('/api/v1/auth/register', {
    data: { email, password: PASSWORD, timezone: 'Europe/Lisbon', locale: 'pt-PT' },
  })
  expect(register.status(), await register.text()).toBe(202)
  const link = new URL(await getVerificationLink(page.request, email))
  const verify = await page.request.post('/api/v1/auth/verify-email', {
    headers: { 'X-CSRF-Token': await csrf(page) },
    data: { query: link.search.slice(1) },
  })
  expect(verify.status(), await verify.text()).toBe(204)
  const login = await page.request.post('/api/v1/auth/login', {
    data: { email, password: PASSWORD },
  })
  expect(login.ok(), await login.text()).toBeTruthy()
  return { email, password: PASSWORD }
}

export async function loginViaUi(page: Page, email: string, password = PASSWORD) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Palavra-passe').fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('link', { name: 'Painel', exact: true })).toBeVisible()
}

/** Cria uma conta pela API. `openingBalance` no formato da API ("1000.00"). */
export async function createAccount(
  page: Page,
  name: string,
  openingBalance = '0.00',
  type = 'CHECKING',
  /** As linhas de uma importação anteriores a esta data ficam com erro (BEFORE_OPENING_DATE). */
  openingDate = today(),
) {
  const res = await page.request.post('/api/v1/accounts', {
    headers: { 'X-CSRF-Token': await csrf(page) },
    data: { name, type, openingBalance, openingDate },
  })
  expect(res.status(), await res.text()).toBe(201)
  return (await res.json()) as { id: string; name: string }
}

/** Hoje (YYYY-MM-DD) em Lisboa, o fuso dos utilizadores de teste. */
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
