import { test, expect } from '@playwright/test'
import { getVerificationLink, loginViaUi, PASSWORD, uniqueEmail } from './helpers.ts'

test('registo → verificação → conta → transação → orçamento → painel', async ({
  page,
  request,
}) => {
  const email = uniqueEmail()

  // Registo pela UI
  await page.goto('/register')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Palavra-passe').fill(PASSWORD)
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByRole('heading', { name: 'Confirma o teu email' })).toBeVisible()

  // Verificação pelo link do email, lido no Mailpit
  await page.goto(await getVerificationLink(request, email))
  await expect(page.getByRole('heading', { name: 'Email confirmado' })).toBeVisible()

  await loginViaUi(page, email)

  // Conta
  await page.getByRole('link', { name: 'Contas', exact: true }).click()
  // sem contas, o botão está no estado vazio
  await page.getByRole('button', { name: 'Nova conta' }).first().click()
  const accountDialog = page.getByRole('dialog')
  await accountDialog.getByLabel('Nome').fill('Conta E2E')
  await accountDialog.getByLabel('Saldo inicial').fill('1000,00')
  await accountDialog.getByRole('button', { name: 'Criar conta' }).click()
  await expect(accountDialog).toBeHidden()
  const account = page.getByRole('listitem').filter({ hasText: 'Conta E2E' })
  await expect(account).toContainText(/1\s000,00\s€/)

  // Transação (despesa): com uma só conta, a conta já vem escolhida
  await page.getByRole('link', { name: 'Transações', exact: true }).click()
  await page.getByRole('button', { name: 'Adicionar transação' }).click()
  const txDialog = page.getByRole('dialog')
  await expect(txDialog.getByRole('radio', { name: 'Despesa' })).toBeChecked()
  await txDialog.getByLabel('Montante').fill('45,20')
  // os Select do shadcn são Radix: abre-se o trigger e escolhe-se a opção
  await txDialog.getByLabel('Categoria').click()
  await page.getByRole('option', { name: 'Supermercado' }).click()
  await txDialog.getByLabel('Descrição').fill('Compras E2E')
  await txDialog.getByRole('button', { name: 'Guardar transação' }).click()
  await expect(txDialog).toBeHidden()
  await expect(page.getByRole('row').filter({ hasText: 'Compras E2E' })).toContainText(/45,20\s€/)

  // Orçamento
  await page.getByRole('link', { name: 'Orçamentos', exact: true }).click()
  await page.getByRole('button', { name: 'Novo orçamento' }).click()
  const budgetDialog = page.getByRole('dialog')
  await budgetDialog.getByLabel('Categoria').click()
  await page.getByRole('option', { name: 'Supermercado' }).click()
  await budgetDialog.getByLabel('Limite do mês').fill('200')
  await budgetDialog.getByRole('button', { name: 'Criar orçamento' }).click()
  await expect(budgetDialog).toBeHidden()
  await expect(page.getByText(/45,20\s€ de 200\s€/)).toBeVisible()

  // Painel
  await page.getByRole('link', { name: 'Painel', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Painel' })).toBeVisible()
  await expect(page.getByText('Compras E2E')).toBeVisible()
  await expect(page.getByText(/45,20\s€ de 200\s€/)).toBeVisible()
})
