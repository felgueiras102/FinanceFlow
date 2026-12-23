import { test, expect, type Page } from '@playwright/test'
import { createAccount, newUser } from './helpers.ts'

test.use({ viewport: { width: 390, height: 667 } })

/** O diálogo cabe no ecrã e o último botão alcança-se com scroll. */
async function expectReachable(page: Page, button: string) {
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  await expect
    .poll(async () => {
      const box = await dialog.boundingBox()
      return box ? Math.round(box.y + box.height) : Infinity
    })
    .toBeLessThanOrEqual(667)
  const submit = dialog.getByRole('button', { name: button, exact: true })
  await submit.scrollIntoViewIfNeeded()
  await expect(submit).toBeInViewport({ ratio: 1 })
}

test('os formulários cabem num telemóvel pequeno', async ({ page }) => {
  await newUser(page)
  await createAccount(page, 'Conta à ordem', '1000.00')
  await createAccount(page, 'Poupança', '0.00', 'SAVINGS')

  await page.goto('/transactions')
  await page.getByRole('button', { name: 'Adicionar transação' }).click()
  await expectReachable(page, 'Cancelar')

  await page.goto('/accounts')
  await page.getByRole('button', { name: 'Transferir entre contas' }).click()
  await expectReachable(page, 'Cancelar')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Nova conta' }).click()
  await expectReachable(page, 'Cancelar')
})

test('num tablet, as ações das importações por confirmar veem-se inteiras', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 })
  await newUser(page)
  await createAccount(page, 'Conta Importação', '0.00', 'CHECKING', '2026-01-01')
  await page.goto('/imports/new')
  await page.getByLabel('Escolher ficheiro').setInputFiles('e2e/fixtures/extrato-pt.csv')
  await page.getByRole('button', { name: 'Carregar e continuar' }).click()
  await page.getByRole('columnheader', { name: /Descrição/ }).waitFor()

  await page.goto('/imports')
  await expect(page.getByRole('button', { name: /^Descartar/ })).toBeInViewport({ ratio: 1 })
})
