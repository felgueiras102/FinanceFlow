import AxeBuilder from '@axe-core/playwright'
import { test, expect, type Page } from '@playwright/test'
import { createAccount, csrf, newUser } from './helpers.ts'

const PUBLIC = ['/login', '/register', '/forgot-password']
/**
 * Em grupos, e não num só teste: o axe demora 2 a 3 s por página, e as 13 juntas passavam os 30 s
 * de limite. Um teste por página criava um utilizador para cada uma (o registo tem limite por IP).
 */
const PRIVATE = [
  ['/', '/transactions', '/accounts', '/transfers'],
  ['/budgets', '/recurrences', '/goals', '/reports'],
  ['/imports', '/imports/new', '/settings', '/profile', '/pagina-que-nao-existe'],
]

/** As regras WCAG 2.1 A e AA. */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

/** Falha com qualquer violação crítica ou séria, com a lista no erro. */
async function expectNoSeriousViolations(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(TAGS)
    // o "ff" do logótipo: o texto de um logótipo não tem mínimo de contraste (WCAG 1.4.3)
    .exclude('[data-logo]')
    .analyze()
  const found = violations
    .filter((v) => v.impact === 'critical' || v.impact === 'serious')
    .map(
      (v) =>
        `${v.impact} ${v.id}: ${v.help} → ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)}`).join(', ')}`,
    )
  expect(found, label).toEqual([])
}

/** Com dados, para as páginas mostrarem tabelas, gráficos e listas, e não só os estados vazios. */
async function withData(page: Page) {
  await newUser(page)
  const account = await createAccount(page, 'Conta à ordem', '1000.00')
  await createAccount(page, 'Poupança', '0.00', 'SAVINGS')
  const categories = (await (await page.request.get('/api/v1/categories')).json()) as {
    id: string
    kind: string
  }[]
  const expense = categories.find((c) => c.kind === 'EXPENSE')
  const res = await page.request.post('/api/v1/transactions', {
    headers: { 'X-CSRF-Token': await csrf(page) },
    data: {
      type: 'EXPENSE',
      accountId: account.id,
      categoryId: expense?.id,
      amount: '45.20',
      date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' }),
      description: 'Compras',
    },
  })
  expect(res.status(), await res.text()).toBe(201)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`acessibilidade (tema ${colorScheme === 'light' ? 'claro' : 'escuro'})`, () => {
    // o tema de origem é o claro: escolhe-se antes de a app arrancar
    test.beforeEach(({ page }) =>
      page.addInitScript((theme) => localStorage.setItem('theme', theme), colorScheme),
    )

    for (const path of PUBLIC) {
      test(`${path} sem violações`, async ({ page }) => {
        await page.goto(path)
        await page.getByRole('heading', { level: 1 }).waitFor()
        await expectNoSeriousViolations(page, path)
      })
    }

    for (const paths of PRIVATE) {
      test(`páginas privadas sem violações: ${paths.join(', ')}`, async ({ page }) => {
        await withData(page)
        for (const path of paths) {
          await page.goto(path)
          await page.getByRole('heading', { level: 1 }).waitFor()
          // espera que os dados cheguem: o axe numa página com esqueletos não prova nada
          await expect(page.getByText('A carregar…')).toHaveCount(0)
          await expectNoSeriousViolations(page, path)
        }
      })
    }

    test('diálogos abertos sem violações', async ({ page }) => {
      await withData(page)
      await page.goto('/transactions')
      await page.getByRole('button', { name: 'Adicionar transação' }).click()
      await page.getByRole('dialog').waitFor()
      await expectNoSeriousViolations(page, 'Nova transação')
      await page.keyboard.press('Escape')

      await page.goto('/accounts')
      await page.getByRole('button', { name: 'Transferir entre contas' }).click()
      await page.getByRole('dialog').waitFor()
      await expectNoSeriousViolations(page, 'Nova transferência')
    })
  })
}

test.describe('teclado', () => {
  test('o link "Saltar para o conteúdo" é o primeiro e leva ao conteúdo', async ({ page }) => {
    await newUser(page)
    await page.goto('/')
    await page.getByRole('heading', { level: 1 }).waitFor()

    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Saltar para o conteúdo' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.locator('main')).toBeFocused()
  })

  test('os diálogos prendem o foco e devolvem-no ao fechar', async ({ page }) => {
    await withData(page)
    await page.goto('/transactions')
    const opener = page.getByRole('button', { name: 'Adicionar transação' })
    await opener.click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()

    // dezenas de Tabs depois, o foco continua dentro do diálogo
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((el) => el.contains(el.ownerDocument.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()
  })

  test('um formulário inválido liga os erros aos campos', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Entrar' }).click()
    const email = page.getByLabel('Email')
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    const describedBy = await email.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    await expect(page.locator(`[id="${describedBy}"]`)).not.toBeEmpty()
  })

  test('cada página tem o seu título no separador', async ({ page }) => {
    await page.goto('/login')
    await expect(page).toHaveTitle('Entrar · FinanceFlow')
    await newUser(page)
    await page.goto('/transactions')
    await expect(page).toHaveTitle('Transações · FinanceFlow')
  })
})
