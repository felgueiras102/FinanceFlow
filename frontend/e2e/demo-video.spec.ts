import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'

/**
 * O vídeo de demonstração (#73). Não corre na CI, só a pedido, com os dados acabados de repor:
 *   docker compose exec api php bin/console app:demo:seed --reset
 *   cd frontend && VIDEO=/tmp/financeflow-video npx playwright test demo-video
 *
 * Deixa na pasta as imagens e o `frames.txt`. O ffmpeg junta-as num MP4 (o vídeo do próprio Playwright
 * é WebM com pouca qualidade para texto):
 *   ffmpeg -f concat -i frames.txt -vf fps=30 -c:v libx264 -crf 20 -pix_fmt yuv420p \
 *     -movflags +faststart demo.mp4
 *
 * O extrato de exemplo tem datas de dezembro de 2026: só faz sentido gravar depois disso.
 */
const DIR = process.env.VIDEO ?? ''
test.skip(!DIR, 'Só corre com VIDEO=<pasta>')

// 1920×1080 no vídeo, com a página a 150% para o texto se ler
// (sem `trace`: também grava o ecrã, e fixava as imagens em 800×450)
test.use({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1.5,
  launchOptions: {
    // sem isto, as imagens do ecrã saem a 1280×720
    args: ['--force-device-scale-factor=1.5'],
    // os campos de data seguem a língua do browser, não o `locale` da página
    env: { ...process.env, LANGUAGE: 'pt_PT' } as Record<string, string>,
  },
  trace: 'off',
  actionTimeout: 10_000,
})

/** Guarda cada imagem do ecrã e, no fim, a duração de cada uma. */
async function record(page: Page) {
  mkdirSync(DIR, { recursive: true })
  const frames: { name: string; at: number }[] = []
  await page.screencast.start({
    size: { width: 1920, height: 1080 },
    quality: 95,
    onFrame: ({ data, timestamp }) => {
      const name = `${String(frames.length).padStart(5, '0')}.jpg`
      writeFileSync(`${DIR}/${name}`, data)
      frames.push({ name, at: timestamp })
    },
  })
  return async () => {
    await page.screencast.stop()
    const lines = frames.map(({ name, at }, i) => {
      const next = frames[i + 1]?.at ?? at + 1000
      return `file '${name}'\nduration ${((next - at) / 1000).toFixed(3)}`
    })
    writeFileSync(`${DIR}/frames.txt`, `ffconcat version 1.0\n${lines.join('\n')}\n`)
  }
}

test('vídeo de demonstração', async ({ page }) => {
  test.setTimeout(300_000)
  const beat = (ms: number) => page.waitForTimeout(ms)

  let caption: { dispose(): Promise<void> } | undefined
  async function hush() {
    await caption?.dispose()
    caption = undefined
  }
  /** A legenda no fundo do ecrã, à esquerda das notificações. Fica até à seguinte ou à página seguinte. */
  async function say(text: string) {
    await hush()
    caption = await page.screencast.showOverlay(
      `<div style="position:fixed;left:268px;bottom:20px;padding:9px 18px;
        border-radius:10px;border:1px solid rgba(255,255,255,.35);background:rgba(12,20,17,.94);color:#fff;white-space:nowrap;
        font:500 17px/1.4 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.35)">${text}</div>`,
    )
  }
  async function click(target: Locator, pause = 900) {
    await target.click()
    await beat(pause)
  }
  async function type(target: Locator, text: string) {
    await target.click()
    await target.press('ControlOrMeta+a')
    await target.pressSequentially(text, { delay: 65 })
    await beat(400)
  }
  async function choose(scope: Page | Locator, label: string, option: string | RegExp) {
    await click(scope.getByLabel(label, { exact: true }), 600)
    await click(page.getByRole('option', { name: option }), 500)
  }
  async function open(name: string, title: string | RegExp = name) {
    await hush()
    const menu = page.getByRole('navigation', { name: 'Principal' })
    await click(menu.getByRole('link', { name, exact: true }), 0)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await beat(1200)
  }
  /** Desliza devagar até o elemento ficar a meio do ecrã. */
  async function show(target: Locator, pause: number) {
    await target.evaluate((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center' }))
    await beat(pause)
  }

  await page.addInitScript(() => {
    if (!localStorage.getItem('theme')) localStorage.setItem('theme', 'light')
  })
  await page.goto('/login')
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  await page.waitForLoadState('networkidle')

  const stop = await record(page)
  await page.screencast.showActions({
    duration: 600,
    style: {
      title: 'display:none',
      point:
        'width:26px;height:26px;border-radius:50%;background:rgba(16,122,87,.35);border:2px solid #107a57',
    },
  })

  // 1. Entrar e ver o painel
  await say('FinanceFlow: personal finance, built with Symfony and React')
  await beat(2500)
  await type(page.getByLabel('Email'), 'demo@financeflow.test')
  await type(page.getByLabel('Palavra-passe'), 'demo-password-123')
  await click(page.getByRole('button', { name: 'Entrar' }), 0)
  await expect(page.getByRole('heading', { level: 1, name: /^Olá/ })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await say('The dashboard: balance, income, expenses and budgets for the month')
  await beat(5000)
  await page.mouse.move(800, 450)
  await page.mouse.wheel(0, 420)
  await beat(4000)

  // 2. Uma despesa muda o orçamento
  await open('Orçamentos')
  await say('Each category has a monthly budget. Groceries, before a new expense')
  const budget = page.getByText('Supermercado', { exact: true }).first()
  await show(budget, 4000)
  await open('Transações')
  await say('Adding an expense')
  await click(page.getByRole('button', { name: 'Adicionar transação' }))
  const expense = page.getByRole('dialog')
  await type(expense.getByLabel('Montante'), '84,30')
  await choose(expense, 'Conta', /Conta à ordem/)
  await choose(expense, 'Categoria', 'Supermercado')
  await type(expense.getByLabel('Descrição'), 'Compras de Natal')
  await beat(800)
  await click(expense.getByRole('button', { name: 'Guardar transação' }), 0)
  await expect(expense).toBeHidden()
  await expect(page.getByRole('row').filter({ hasText: 'Compras de Natal' })).toBeVisible()
  await beat(2500)
  await open('Orçamentos')
  await say('The budget is updated straight away')
  await show(budget, 4500)

  // 3. Transferência e estorno
  await open('Contas')
  await say('Account balances, before a transfer')
  await beat(3500)
  await say('Moving 250 € from the current account to savings')
  await click(page.getByRole('button', { name: 'Transferir entre contas' }))
  const transfer = page.getByRole('dialog')
  await choose(transfer, 'De', /Conta à ordem/)
  await choose(transfer, 'Para', /Poupança/)
  await type(transfer.getByLabel('Montante'), '250,00')
  await type(transfer.getByLabel('Descrição'), 'Reforço da poupança')
  await say('The form shows both balances after the transfer')
  await beat(3500)
  await click(transfer.getByRole('button', { name: 'Transferir' }), 0)
  await expect(transfer).toBeHidden()
  await say('Both accounts changed, and the total stayed the same')
  await beat(4500)
  await click(page.getByRole('link', { name: 'Ver todas' }), 0)
  await expect(page.getByRole('heading', { level: 1, name: 'Transferências' })).toBeVisible()
  await say('Undoing a transfer does not delete it: it is reversed')
  await beat(2500)
  const row = page.getByRole('row').filter({ hasText: 'Reforço da poupança' })
  await click(row.getByRole('button', { name: /^Estornar/ }), 1800)
  await click(page.getByRole('alertdialog').getByRole('button', { name: 'Estornar' }), 0)
  await expect(row).toContainText('Estornada')
  await say('The original stays in the history')
  await beat(2500)
  await open('Contas')
  await say('And both balances are back')
  await beat(3000)

  // 4. Importar um extrato
  await hush()
  await page.goto('/imports/new')
  await expect(page.getByRole('button', { name: 'Carregar e continuar' })).toBeVisible()
  await say('Importing a bank statement (CSV)')
  await beat(1500)
  await choose(page, 'Conta', /Conta à ordem/)
  await page.getByLabel('Escolher ficheiro').setInputFiles('../docs/samples/extrato-exemplo.csv')
  await beat(1800)
  await click(page.getByRole('button', { name: 'Carregar e continuar' }), 0)
  await expect(page.getByRole('columnheader', { name: /Descrição/ })).toBeVisible()
  await say('Columns, date format and decimal separator are detected')
  await beat(4500)
  await click(page.getByRole('button', { name: 'Continuar', exact: true }), 0)
  await expect(page.getByRole('tab', { name: 'Válidas · 10' })).toBeVisible()
  await say('Every row is checked: 10 valid, 1 duplicate, 1 with an error')
  await beat(4500)
  await click(page.getByRole('tab', { name: 'Duplicadas · 1' }), 0)
  await say('The duplicate is flagged, and left out unless you accept it')
  await beat(3500)
  await click(page.getByRole('tab', { name: 'Com erro · 1' }), 0)
  await say('The invalid row says what is wrong: 31 November does not exist')
  await beat(3500)
  await click(page.getByRole('button', { name: 'Continuar com 10 transações' }), 0)
  await expect(page.getByRole('heading', { name: 'Vais importar 10 transações' })).toBeVisible()
  await say('Nothing is saved until you confirm')
  await beat(3000)
  await click(page.getByRole('button', { name: 'Importar 10 transações' }), 0)
  await expect(page.getByRole('heading', { name: '10 transações importadas' })).toBeVisible()
  await say('10 transactions imported')
  await beat(2500)
  await hush()
  await click(page.getByRole('link', { name: 'Ver transações' }), 0)
  await expect(page.getByRole('heading', { level: 1, name: 'Transações' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await beat(3500)

  // 5. Relatórios e tema escuro
  await open('Relatórios')
  await say('Reports for the whole year')
  await click(page.getByRole('main').getByText('Ano', { exact: true }), 0)
  await expect(page.getByRole('button', { name: 'Período: 2026' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await say('Spending by category, and the balance at the end of each month')
  await beat(5000)
  await click(page.getByRole('button', { name: /Conta pessoal/ }), 900)
  await click(page.getByRole('menuitemradio', { name: 'Escuro' }), 0)
  await say('Dark theme included')
  await beat(3000)
  await show(page.getByRole('table').first(), 3500)
  await open('Painel', /^Olá/)
  await say('Code, tests and docs: github.com/felgueiras102/FinanceFlow')
  await beat(4500)
  await stop()
})
