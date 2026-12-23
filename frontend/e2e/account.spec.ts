import { expect, test } from '@playwright/test'
import { createAccount, newUser, PASSWORD, uniqueEmail } from './helpers.ts'

test('registar um email que já tem conta não o revela', async ({ page }) => {
  const { email } = await newUser(page)
  await page.context().clearCookies()

  for (const address of [email, uniqueEmail()]) {
    await page.goto('/register')
    await page.getByLabel('Email').fill(address)
    await page.getByLabel('Palavra-passe').fill(PASSWORD)
    await page.getByRole('button', { name: 'Criar conta' }).click()
    await expect(page.getByRole('heading', { name: 'Confirma o teu email' })).toBeVisible()
    await expect(page.getByText(`Enviámos um email para ${address}.`)).toBeVisible()
  }
})

test('apagar a conta pede a palavra-passe e acaba com o acesso', async ({ page }) => {
  const { email } = await newUser(page)
  await createAccount(page, 'Conta a apagar', '10.00')

  await page.goto('/profile')
  await page.getByRole('button', { name: 'Apagar a minha conta' }).click()
  const dialog = page.getByRole('alertdialog')
  await dialog.getByLabel('Palavra-passe').fill('errada-errada-1')
  await dialog.getByRole('button', { name: 'Apagar tudo' }).click()
  await expect(dialog.getByText('A palavra-passe não está certa.')).toBeVisible()

  await dialog.getByLabel('Palavra-passe').fill(PASSWORD)
  await dialog.getByRole('button', { name: 'Apagar tudo' }).click()
  await expect(page.getByText('A tua conta e os teus dados foram apagados.')).toBeVisible()
  await expect(page).toHaveURL('/login')

  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Palavra-passe').fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('alert')).toContainText('Email ou palavra-passe inválidos.')
})
