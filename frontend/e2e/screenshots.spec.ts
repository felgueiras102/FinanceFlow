import { expect, test, type Page } from '@playwright/test'
import { csrf } from './helpers.ts'

/**
 * As imagens do README. Não corre na CI, só a pedido, com os dados de demonstração até 30 de novembro:
 *   docker compose exec api php bin/console app:demo:seed --reset --until=2026-11-30
 *   cd frontend && SCREENSHOTS=1 npx playwright test screenshots
 */
test.skip(!process.env.SCREENSHOTS, 'Só corre com SCREENSHOTS=1')

const MONTH = 'from=2026-11-01&to=2026-11-30'
const PAGES = [
  [`/?${MONTH}`, 'overview'],
  [`/transactions?${MONTH}`, 'transactions'],
  ['/budgets?month=2026-11', 'budgets'],
  ['/reports?from=2025-12-01&to=2026-11-30', 'reports'],
] as const

/** Entra na conta de demonstração, com o tema escolhido e o relógio do browser no fim de novembro. */
async function openDemo(page: Page, theme: 'light' | 'dark' = 'light') {
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'))
  await page.addInitScript((value) => localStorage.setItem('theme', value), theme)
  const login = await page.request.post('/api/v1/auth/login', {
    data: { email: 'demo@financeflow.test', password: 'demo-password-123' },
  })
  expect(login.ok(), await login.text()).toBeTruthy()
}

async function capture(page: Page, path: string, name: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1000) // as animações dos gráficos são feitas em JS
  await page.screenshot({ path: `../docs/images/${name}.png`, animations: 'disabled' })
}

for (const theme of ['light', 'dark'] as const) {
  test(`páginas principais, tema ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openDemo(page, theme)
    for (const [path, name] of PAGES) await capture(page, path, `${name}-${theme}`)
  })
}

test('telemóvel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDemo(page)
  await capture(page, PAGES[0][0], 'overview-mobile')
})

test('importação: passo de revisão', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openDemo(page)
  await page.goto('/imports/new')
  await page.getByLabel('Conta').click()
  await page.getByRole('option', { name: /Conta à ordem/ }).click()
  await page.getByLabel('Escolher ficheiro').setInputFiles('../docs/samples/extrato-exemplo.csv')
  await page.getByRole('button', { name: 'Carregar e continuar' }).click()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'Válidas · 10' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Duplicadas · 1' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Com erro · 1' })).toBeVisible()
  await capture(page, page.url(), 'import-review-light')

  // não deixa a importação a meio na conta de demonstração
  const cancel = await page.request.delete(
    `/api/v1/imports/${page.url().match(/imports\/([^/?]+)/)?.[1]}`,
    {
      headers: { 'X-CSRF-Token': await csrf(page) },
    },
  )
  expect(cancel.ok(), await cancel.text()).toBeTruthy()
})
