import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Account } from '@/features/accounts/types'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch, ApiError } from '@/lib/api'
import { money } from '@/lib/format'
import { ContributeDialog } from './ContributeDialog'
import type { SavingsGoal } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

// a descrição acessível mantém os espaços especiais do Intl
const eur = (value: string) => money(value, 'pt-PT', 'EUR')

const account = (id: string, name: string, balance: string, allocated: string): Account => {
  const available = (Number(balance) - Number(allocated)).toFixed(2)
  return {
    id,
    name,
    type: 'CHECKING',
    openingBalance: '0.00',
    openingDate: '2026-01-01',
    currency: 'EUR',
    archived: false,
    balance,
    transactionCount: 3,
    archivedAt: null,
    creditLimit: null,
    creditUsed: null,
    creditAvailable: null,
    allocated,
    available,
    warning: Number(available) < 0,
    institution: null,
    iban: null,
    cardLastDigits: null,
    lastTransactionDate: null,
  }
}

const accounts = [
  account('a-ordem', 'Conta à ordem', '8000.00', '67.85'), // disponível 7 932,15 €
  account('a-cart', 'Carteira', '361.00', '500.00'), // disponível -139,00 €
  account('a-usd', 'Conta em dólares', '900.00', '0.00'),
]
accounts[2].currency = 'USD'

const goal: SavingsGoal = {
  id: 'g-carro',
  name: 'Revisão do carro',
  targetAmount: '650.00',
  currency: 'EUR',
  targetDate: '2026-06-30',
  status: 'ACTIVE',
  contributed: '500.00',
  remaining: '150.00',
  progressPercent: 76,
}

const posts = () =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method === 'POST')
    .map(([path, init]) => [path, JSON.parse(init!.body as string)])

function renderDialog(g: SavingsGoal = goal) {
  const onOpenChange = vi.fn()
  renderWithProviders(
    <ContributeDialog
      goal={g}
      accounts={accounts}
      locale="pt-PT"
      today="2026-03-12"
      open
      onOpenChange={onOpenChange}
    />,
  )
  const dialog = within(screen.getByRole('dialog', { name: 'Contribuir' }))
  return { dialog, onOpenChange }
}

async function chooseAccount(name: string) {
  await userEvent.click(screen.getByRole('combobox', { name: 'Conta' }))
  await userEvent.click(await screen.findByRole('option', { name }))
}

beforeEach(() => {
  vi.mocked(apiFetch)
    .mockReset()
    .mockResolvedValue({ ...goal } as never)
})

test('suggests the account with the most money available, not the first one', () => {
  renderWithProviders(
    <ContributeDialog
      goal={goal}
      accounts={[accounts[1], accounts[0]]}
      locale="pt-PT"
      today="2026-03-12"
      open
      onOpenChange={vi.fn()}
    />,
  )
  const dialog = within(screen.getByRole('dialog', { name: 'Contribuir' }))
  expect(dialog.getByRole('combobox', { name: 'Conta' })).toHaveTextContent('Conta à ordem')
})

test('previews the goal after the contribution and posts a normalised amount', async () => {
  const { dialog, onOpenChange } = renderDialog()
  expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
    `Revisão do carro · ${eur('500')} de ${eur('650')}`,
  )
  // a primeira conta ativa vem escolhida, com o disponível por baixo
  expect(dialog.getByRole('combobox', { name: 'Conta' })).toHaveAccessibleDescription(
    `Disponível: ${eur('7932.15')}`,
  )
  expect(dialog.getByLabelText('Data')).toHaveValue('2026-03-12')
  // só as contas na moeda do objetivo
  await userEvent.click(dialog.getByRole('combobox', { name: 'Conta' }))
  expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
    'Conta à ordem',
    'Carteira',
  ])
  await userEvent.keyboard('{Escape}')

  // sem valor válido não há previsão
  expect(dialog.queryByText(/Ficas com/)).toBeNull()
  await userEvent.type(dialog.getByLabelText('Quanto'), '100,5')
  expect(dialog.getByText(/Ficas com/)).toHaveTextContent('Ficas com 600,50 €')
  expect(dialog.getByText('92 %')).toBeInTheDocument()
  expect(
    dialog.getByText('É uma reserva. O dinheiro continua na conta e o saldo não muda.'),
  ).toBeInTheDocument()
  expect(dialog.queryByRole('status')).toBeNull()

  await userEvent.type(dialog.getByLabelText('Nota'), 'Subsídio de março')
  await userEvent.click(dialog.getByRole('button', { name: 'Reservar' }))

  await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  expect(posts()).toEqual([
    [
      '/savings-goals/g-carro/contributions',
      { accountId: 'a-ordem', amount: '100.5', date: '2026-03-12', note: 'Subsídio de março' },
    ],
  ])
})

test('warns before submitting when the account becomes over-allocated, without blocking', async () => {
  const { dialog, onOpenChange } = renderDialog()
  await chooseAccount('Carteira')
  expect(dialog.getByRole('combobox', { name: 'Conta' })).toHaveAccessibleDescription(
    `Disponível: ${eur('-139')}`,
  )
  await userEvent.type(dialog.getByLabelText('Quanto'), '50')

  const warning = dialog.getByRole('status')
  expect(warning).toHaveTextContent('Estás a reservar mais do que tens')
  expect(warning).toHaveTextContent(
    'Carteira tem 361,00 € e ficas com 550,00 € reservados. Podes continuar, mas faltam 189,00 € para cobrir as reservas.',
  )
  // a previsão e a nota dão lugar ao aviso; nada foi enviado ainda
  expect(dialog.queryByText(/Ficas com/)).toBeNull()
  expect(dialog.queryByText(/É uma reserva/)).toBeNull()
  expect(posts()).toEqual([])

  await userEvent.click(dialog.getByRole('button', { name: 'Reservar na mesma' }))
  await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  expect(posts()).toEqual([
    [
      '/savings-goals/g-carro/contributions',
      { accountId: 'a-cart', amount: '50', date: '2026-03-12' },
    ],
  ])
})

test('an amount above what is available also warns on an account with money left', async () => {
  // um alvo grande, para só haver o aviso da conta
  const { dialog } = renderDialog({ ...goal, targetAmount: '20000.00', remaining: '19500.00' })
  await userEvent.type(dialog.getByLabelText('Quanto'), '7932,15')
  expect(dialog.queryByRole('status')).toBeNull()
  await userEvent.type(dialog.getByLabelText('Quanto'), '{Backspace}6')
  expect(dialog.getByRole('status')).toHaveTextContent('faltam 0,01 € para cobrir as reservas')
})

test('warns when the contribution takes the goal above its target, without blocking', async () => {
  const { dialog, onOpenChange } = renderDialog()
  // 500 + 150 = 650: chega ao alvo, sem passar
  await userEvent.type(dialog.getByLabelText('Quanto'), '150')
  expect(dialog.queryByRole('status')).toBeNull()
  expect(dialog.getByText('100 %')).toBeInTheDocument()
  expect(dialog.getByRole('button', { name: 'Reservar' })).toBeEnabled()

  // 500 + 200 = 700: passa 50 € do alvo
  await userEvent.clear(dialog.getByLabelText('Quanto'))
  await userEvent.type(dialog.getByLabelText('Quanto'), '200')
  const warning = dialog.getByRole('status')
  expect(warning).toHaveTextContent('Passas o valor do objetivo')
  expect(warning).toHaveTextContent(
    'Com esta reserva passas o objetivo em 50,00 €. Podes continuar, mas só precisas de 150,00 €.',
  )
  // a previsão continua, com a percentagem real
  expect(dialog.getByText(/Ficas com/)).toHaveTextContent('Ficas com 700,00 €')
  expect(dialog.getByText('107 %')).toBeInTheDocument()
  expect(posts()).toEqual([])

  await userEvent.click(dialog.getByRole('button', { name: 'Reservar na mesma' }))
  await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  expect(posts()).toEqual([
    [
      '/savings-goals/g-carro/contributions',
      { accountId: 'a-ordem', amount: '200', date: '2026-03-12' },
    ],
  ])
})

test('a goal already at its target warns that the reservation stays above it', async () => {
  const { dialog } = renderDialog({
    ...goal,
    contributed: '650.00',
    remaining: '0.00',
    progressPercent: 100,
  })
  await userEvent.type(dialog.getByLabelText('Quanto'), '10')
  expect(dialog.getByRole('status')).toHaveTextContent(
    'O objetivo já está atingido. Podes continuar, mas esta reserva fica acima do alvo.',
  )
  expect(dialog.getByRole('button', { name: 'Reservar na mesma' })).toBeEnabled()
})

test('both warnings show when the account and the goal are over', async () => {
  const { dialog } = renderDialog()
  await chooseAccount('Carteira')
  await userEvent.type(dialog.getByLabelText('Quanto'), '200')
  const warnings = dialog.getAllByRole('status')
  expect(warnings).toHaveLength(2)
  expect(warnings[0]).toHaveTextContent('Estás a reservar mais do que tens')
  expect(warnings[1]).toHaveTextContent('Passas o valor do objetivo')
})

test('validates the amount before sending', async () => {
  const { dialog } = renderDialog()
  await userEvent.type(dialog.getByLabelText('Quanto'), '0')
  await userEvent.click(dialog.getByRole('button', { name: 'Reservar' }))
  expect(await dialog.findByText('Escreve um valor maior que zero.')).toBeInTheDocument()
  await userEvent.clear(dialog.getByLabelText('Quanto'))
  await userEvent.type(dialog.getByLabelText('Quanto'), '12,345')
  expect(await dialog.findByText('Valor inválido. Usa, por exemplo, 150,00.')).toBeInTheDocument()
  expect(posts()).toEqual([])
})

test('a goal that no longer accepts contributions (409) closes the dialog', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError({ title: 'Conflict', status: 409 }))
  const { dialog, onOpenChange } = renderDialog()
  await userEvent.type(dialog.getByLabelText('Quanto'), '10')
  await userEvent.click(dialog.getByRole('button', { name: 'Reservar' }))
  await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
})
