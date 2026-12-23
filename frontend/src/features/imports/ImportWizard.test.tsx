import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { apiFetch, ApiError } from '@/lib/api'
import { viewOf } from './steps'
import { accounts, batch, categories, importRow, me, renderImports } from './testing'
import type { ImportBatch } from './types'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

let current: ImportBatch
let onWrite: (path: string, init: RequestInit) => unknown

beforeEach(() => {
  current = batch()
  onWrite = () => {
    throw new Error('Unexpected write')
  }
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init = {}) => {
      if (path === '/me') return me() as never
      if (path.startsWith('/accounts')) return accounts as never
      if (path.startsWith('/categories')) return categories as never
      if (init.method) return onWrite(path, init) as never
      if (path.startsWith('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?')) return current as never
      throw new ApiError({ title: 'Not Found', status: 404 })
    })
})

const writes = () =>
  vi
    .mocked(apiFetch)
    .mock.calls.filter(([, init]) => init?.method)
    .map(([path, init]) => [init?.method, path, init?.body && JSON.parse(init.body as string)])

describe('viewOf', () => {
  test('the step comes from the batch status; ?step only picks among the allowed ones', () => {
    expect(viewOf('UPLOADED', null)).toBe('mapping')
    expect(viewOf('UPLOADED', 'confirm')).toBe('mapping')
    expect(viewOf('VALIDATED', null)).toBe('review')
    expect(viewOf('VALIDATED', 'confirm')).toBe('confirm')
    expect(viewOf('VALIDATED', 'mapping')).toBe('mapping')
    expect(viewOf('CONFIRMED', 'mapping')).toBe('done')
    expect(viewOf('EXPIRED', null)).toBe('expired')
  })
})

test('UPLOADED: maps the columns guessed from the header and goes on to the review', async () => {
  current = batch({
    status: 'UPLOADED',
    filename: 'extrato_cgd_marco_2026.csv',
    mapping: null,
    preview: [
      ['DATA MOV.', 'DATA VALOR', 'DESCRIÇÃO', 'DÉBITO', 'CRÉDITO', 'SALDO'],
      ['01/03/2026', '01/03/2026', 'COMPRA PINGO DOCE LISBOA', '38,12', '', '7 961,88'],
      ['04/03/2026', '04/03/2026', 'REEMBOLSO IRS AT', '', '312,40', '7 537,07'],
    ],
  })
  onWrite = () => {
    current = batch({ rows: { items: [importRow(2)], page: 1, limit: 50, total: 1 } })
    return { id: '0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01', status: 'VALIDATED' }
  }
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')

  expect(await screen.findByText('Passo 2 de 4 · diz-nos o que é cada coluna')).toBeInTheDocument()
  // 3 linhas no ficheiro, a primeira é o cabeçalho
  expect(screen.getByText('Mostramos as primeiras 2 linhas.')).toBeInTheDocument()
  const steps = within(screen.getByRole('list', { name: 'Passos' }))
  expect(steps.getByText('Carregar ficheiro')).toHaveTextContent('(concluído)')
  expect(steps.getByRole('listitem', { current: 'step' })).toHaveTextContent('Mapear colunas')
  expect(screen.getByLabelText('Separador')).toHaveValue('Ponto e vírgula ( ; )')
  expect(
    screen.getByRole('switch', { name: 'A primeira linha tem os nomes das colunas' }),
  ).toBeChecked()
  const role = (name: string) => screen.getByRole('combobox', { name: `Papel da coluna ${name}` })
  expect(role('DATA MOV.')).toHaveTextContent('Data')
  expect(role('DATA VALOR')).toHaveTextContent('Ignorar')
  expect(role('DÉBITO')).toHaveTextContent('Débito')
  expect(screen.getByRole('combobox', { name: 'Formato da data' })).toHaveTextContent('dd/mm/aaaa')
  expect(screen.getByRole('combobox', { name: 'Casas decimais' })).toHaveTextContent('Vírgula')
  expect(screen.getByText('COMPRA PINGO DOCE LISBOA')).toBeInTheDocument()
  expect(screen.queryByRole('cell', { name: 'DATA MOV.' })).toBeNull() // o cabeçalho não é uma linha

  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  expect(await screen.findByRole('tab', { name: 'Todas · 6' })).toBeInTheDocument()
  expect(writes()).toEqual([
    [
      'PUT',
      '/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01/mapping',
      {
        dateColumn: 0,
        descriptionColumn: 2,
        debitColumn: 3,
        creditColumn: 4,
        dateFormat: 'd/m/Y',
        decimalSeparator: ',',
        hasHeader: true,
      },
    ],
  ])
})

test('UPLOADED: says what is missing instead of sending an incomplete mapping', async () => {
  current = batch({
    status: 'UPLOADED',
    mapping: null,
    preview: [
      ['Quando', 'O quê', 'Quanto'],
      ['01/03/2026', 'Pingo Doce', '-38,12'],
    ],
  })
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  await userEvent.click(await screen.findByRole('button', { name: 'Continuar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Indica a coluna da data e a da descrição.',
  )

  await userEvent.click(screen.getByRole('combobox', { name: 'Papel da coluna Quando' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Data' }))
  await userEvent.click(screen.getByRole('combobox', { name: 'Papel da coluna O quê' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Descrição' }))
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Indica a coluna do valor, ou as de débito e crédito.',
  )
  expect(writes()).toEqual([])
})

test('VALIDATED with ?step=confirm: shows the totals and imports', async () => {
  onWrite = () => {
    current = batch({
      status: 'CONFIRMED',
      summary: { ...batch().summary, imported: 2 },
    })
    return { id: '0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01', status: 'CONFIRMED', imported: 2 }
  }
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?step=confirm')

  expect(await screen.findByText('Vais importar 2 transações')).toBeInTheDocument()
  expect(screen.getByText('Passo 4 de 4 · confirma')).toBeInTheDocument()
  await waitFor(() =>
    expect(
      screen.getByText('Para a Conta à ordem, entre 2 e 7 de fevereiro de 2026.'),
    ).toBeInTheDocument(),
  )
  const totals = (label: string) => screen.getByText(label).nextElementSibling
  expect(totals('Entradas')).toHaveTextContent('+ 80,00 €')
  expect(totals('Saídas')).toHaveTextContent('− 103,48 €')
  expect(totals('Diferença no saldo')).toHaveTextContent('− 23,48 €')
  expect(totals('Linhas duplicadas, ignoradas')).toHaveTextContent('2')
  expect(screen.getByText('1 vai ficar sem categoria')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Importar 2 transações' }))
  expect(await screen.findByRole('heading', { name: 'Importação concluída' })).toBeInTheDocument()
  expect(writes()).toEqual([
    ['POST', '/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01/confirm', undefined],
  ])
  // o ?step=confirm sai do endereço, para recarregar não voltar à confirmação
  await waitFor(() =>
    expect(screen.getByTestId('location')).toHaveTextContent(
      /^\/imports\/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01$/,
    ),
  )
})

test('a failed confirmation says that nothing was saved', async () => {
  onWrite = () => {
    throw new ApiError({ title: 'Server Error', status: 500 })
  }
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?step=confirm')
  await userEvent.click(await screen.findByRole('button', { name: 'Importar 2 transações' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Não foi possível importar. Nada foi gravado; tenta de novo.',
  )
})

test('CONFIRMED: shows what was imported and what was left out, without the steps', async () => {
  current = batch({
    status: 'CONFIRMED',
    summary: { ...batch().summary, total: 42, imported: 39, duplicate: 3, invalid: 0, skipped: 0 },
  })
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?step=mapping')
  expect(await screen.findByRole('heading', { name: 'Importação concluída' })).toBeInTheDocument()
  expect(screen.getByText('39 transações importadas')).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Passos' })).toBeNull()
  expect(screen.getByText('Ignoradas').nextElementSibling).toHaveTextContent('3')
  expect(screen.getByText('já existiam')).toBeInTheDocument()
  expect(screen.getByText('na Conta à ordem')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Ver transações' })).toHaveAttribute(
    'href',
    '/transactions?accountId=a1&period=all',
  )
  expect(screen.getByRole('link', { name: 'Importar outro ficheiro' })).toHaveAttribute(
    'href',
    '/imports/new',
  )
})

test('EXPIRED: explains it and offers a new import', async () => {
  current = batch({ status: 'EXPIRED' })
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  expect(await screen.findByText('Esta importação expirou')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Importar outro ficheiro' })).toBeInTheDocument()
})

test('an id that is not a UUID is not found, without asking the API', async () => {
  renderImports('/imports/..%2F..%2Fme')
  expect(await screen.findByText('Não encontrámos esta importação')).toBeInTheDocument()
  expect(vi.mocked(apiFetch).mock.calls.filter(([path]) => path.startsWith('/imports'))).toEqual([])
})

test('a UUID the API does not know is not found', async () => {
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-000000000000')
  expect(await screen.findByText('Não encontrámos esta importação')).toBeInTheDocument()
})

test('an unknown import is not found', async () => {
  renderImports('/imports/nope')
  expect(await screen.findByText('Não encontrámos esta importação')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Ver as importações' })).toHaveAttribute(
    'href',
    '/imports',
  )
})

test('VALIDATED with ?step=mapping: back from the review, the real headers and the saved mapping', async () => {
  current = batch({
    preview: [
      ['Data', 'Descrição', 'Valor'],
      ['02/02/2026', 'LIDL', '-23,48'],
    ],
  })
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?step=mapping')
  expect(await screen.findByRole('combobox', { name: 'Papel da coluna Data' })).toHaveTextContent(
    'Data',
  )
  expect(screen.getByRole('combobox', { name: 'Papel da coluna Valor' })).toHaveTextContent('Valor')
  expect(
    screen.getByRole('switch', { name: 'A primeira linha tem os nomes das colunas' }),
  ).toBeChecked()
  await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
  expect(await screen.findByRole('tab', { name: 'Todas · 6' })).toBeInTheDocument()
})

test('without a preview, the mapping falls back to the rows, with numbered columns', async () => {
  current = batch({
    rows: {
      items: [importRow(2, { raw: ['02/02/2026', 'LIDL', '-23,48'] })],
      page: 1,
      limit: 50,
      total: 1,
    },
  })
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?step=mapping')
  expect(
    await screen.findByRole('combobox', { name: 'Papel da coluna Coluna 1' }),
  ).toHaveTextContent('Data')
})

test('a mapping refused by the API is explained in Portuguese', async () => {
  current = batch({
    status: 'UPLOADED',
    mapping: null,
    preview: [
      ['Data', 'Descrição', 'Valor'],
      ['01/03/2026', 'Pingo Doce', '-38,12'],
    ],
  })
  onWrite = () => {
    throw new ApiError({
      title: 'Unprocessable Content',
      status: 422,
      detail: 'The request contains invalid fields.',
      errors: { dateColumn: ['The same column cannot be used twice.'] },
    })
  }
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01')
  await userEvent.click(await screen.findByRole('button', { name: 'Continuar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Escolheste a mesma coluna para dois papéis. Cada coluna só pode ter um.',
  )
})

test('"Rever categorias" opens the review on the valid rows', async () => {
  renderImports('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?step=confirm')
  await userEvent.click(await screen.findByRole('button', { name: 'Rever categorias' }))
  await waitFor(() =>
    expect(screen.getByTestId('location')).toHaveTextContent(
      /^\/imports\/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01\?status=VALID$/,
    ),
  )
})
