import { test, expect, type Page } from '@playwright/test'
import { createAccount, newUser } from './helpers.ts'

// as contas são cartões numa lista (#31)
const accountCard = (page: Page, name: string) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })

async function expectBalances(page: Page, checking: RegExp, savings: RegExp) {
  await page.goto('/accounts')
  await expect(accountCard(page, 'Conta à ordem')).toContainText(checking)
  await expect(accountCard(page, 'Poupança')).toContainText(savings)
}

test('transferência, saldos, estorno e saldos outra vez', async ({ page }) => {
  await newUser(page)
  await createAccount(page, 'Conta à ordem', '1000.00')
  await createAccount(page, 'Poupança', '0.00', 'SAVINGS')

  await expectBalances(page, /Saldo: 1\s000,00\s€/, /Saldo: 0,00\s€/)

  // Transferência pela UI (#38)
  await page.goto('/transfers')
  await page.getByRole('button', { name: 'Nova transferência' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('De', { exact: true }).click()
  await page.getByRole('option', { name: 'Conta à ordem' }).click()
  await dialog.getByLabel('Para', { exact: true }).click()
  await page.getByRole('option', { name: 'Poupança' }).click()
  await dialog.getByLabel('Montante').fill('250,00')
  await dialog.getByLabel('Descrição').fill('Poupança E2E')
  await dialog.getByRole('button', { name: 'Transferir' }).click()
  // espera pela API antes de mudar de página
  await expect(dialog).toBeHidden()

  // os dois lados: uma transferência que só mexe numa conta é o bug que este teste quer apanhar
  await expectBalances(page, /Saldo: 750,00\s€/, /Saldo: 250,00\s€/)

  // Estorno
  await page.goto('/transfers')
  const row = page.getByRole('row').filter({ hasText: 'Poupança E2E' })
  await row.getByRole('button', { name: 'Estornar: Conta à ordem → Poupança' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Estornar' }).click()
  await expect(row).toContainText('Estornada')

  await expectBalances(page, /Saldo: 1\s000,00\s€/, /Saldo: 0,00\s€/)
})
