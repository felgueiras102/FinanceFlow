import { test, expect } from '@playwright/test'
import { createAccount, newUser } from './helpers.ts'

test('importar um CSV português com duplicadas e linhas com erro', async ({ page }) => {
  // a importação exige o email confirmado (#54)
  await newUser(page, { verified: true })
  // aberta antes das datas do extrato (dezembro de 2026): as linhas anteriores à abertura dão erro
  await createAccount(page, 'Conta Importação', '0.00', 'CHECKING', '2026-01-01')

  // Passo 1: com uma só conta, a conta já vem escolhida
  await page.goto('/imports/new')
  await expect(page.getByLabel('Conta')).toContainText('Conta Importação')
  await page.getByLabel('Escolher ficheiro').setInputFiles('e2e/fixtures/extrato-pt.csv')
  await page.getByRole('button', { name: 'Carregar e continuar' }).click()

  // Passo 2: o mapeamento vem sugerido a partir do cabeçalho (Data/Descrição/Valor)
  await expect(page.getByRole('columnheader', { name: /Descrição/ })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()

  // Passo 3: contadores e marcações
  await expect(page.getByRole('tab', { name: 'Válidas · 2' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Com erro · 2' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Duplicadas · 1' })).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Data inválida' })).toContainText(
    'A data 32/12/2026 não existe.',
  )
  await expect(page.getByRole('row').filter({ hasText: 'Valor inválido' })).toContainText(
    'O valor "abc" não é um número.',
  )

  const duplicate = page.getByRole('row').filter({ hasText: 'Aparece mais acima neste ficheiro' })
  await duplicate.getByRole('button', { name: /^Ignorar linha/ }).click()
  await expect(page.getByRole('tab', { name: 'Ignoradas · 1' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Duplicadas · 0' })).toBeVisible()

  // Passo 4
  await page.getByRole('button', { name: 'Continuar com 2 transações' }).click()
  await expect(page.getByRole('heading', { name: 'Vais importar 2 transações' })).toBeVisible()
  await page.getByRole('button', { name: 'Importar 2 transações' }).click()
  await expect(page.getByRole('heading', { name: '2 transações importadas' })).toBeVisible()

  // As transações criadas
  await page.getByRole('link', { name: 'Ver transações' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Transações' })).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Supermercado Continente' })).toHaveCount(1)
  await expect(page.getByRole('row').filter({ hasText: 'Supermercado Continente' })).toContainText(
    /−\s45,20\s€/,
  )
  await expect(page.getByRole('row').filter({ hasText: 'Salário' })).toContainText(
    /\+\s1\s850,00\s€/,
  )
  await expect(
    page.getByRole('row').filter({ hasText: /Data inválida|Valor inválido/ }),
  ).toHaveCount(0)
})
