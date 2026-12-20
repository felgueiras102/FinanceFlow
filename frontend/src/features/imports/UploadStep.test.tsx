import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, ApiError } from '@/lib/api'
import { accounts, batch, me, renderImports } from './testing'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

let session: ReturnType<typeof me>
let upload: () => unknown

beforeEach(() => {
  session = me()
  upload = () => ({ id: '0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01', status: 'UPLOADED', preview: [] })
  vi.mocked(apiFetch)
    .mockReset()
    .mockImplementation(async (path, init) => {
      if (path === '/me') return session as never
      if (path === '/accounts?includeArchived=false') return accounts as never
      if (path === '/accounts?includeArchived=true') return accounts as never
      if (path === '/imports/csv' && init?.method === 'POST') return upload() as never
      if (path.startsWith('/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01?'))
        return batch({ status: 'UPLOADED', preview: [] }) as never
      throw new Error(`Unexpected request: ${init?.method ?? 'GET'} ${path}`)
    })
})

const csv = (name = 'extrato_cgd_marco_2026.csv', content = 'Data;Descrição;Valor\n') =>
  new File([content], name, { type: 'text/csv' })

const uploadCalls = () => vi.mocked(apiFetch).mock.calls.filter(([path]) => path === '/imports/csv')

test('uploads the file to the only account and moves on to the mapping', async () => {
  renderImports('/imports/new')
  expect(await screen.findByRole('heading', { name: 'Importar extrato' })).toBeInTheDocument()
  expect(screen.getByText('Passo 1 de 4 · escolhe a conta e o ficheiro')).toBeInTheDocument()
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Carregar ficheiro')
  expect(await screen.findByRole('combobox', { name: 'Conta' })).toHaveTextContent('Conta à ordem')

  const submit = screen.getByRole('button', { name: 'Carregar e continuar' })
  expect(submit).toBeDisabled()
  await userEvent.upload(screen.getByLabelText('Escolher ficheiro'), csv())
  expect(screen.getByText('extrato_cgd_marco_2026.csv')).toBeInTheDocument()
  await userEvent.click(submit)

  await waitFor(() =>
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/imports/0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01',
    ),
  )
  const body = uploadCalls()[0][1]?.body as FormData
  expect((body.get('file') as File).name).toBe('extrato_cgd_marco_2026.csv')
  expect(body.get('accountId')).toBe('a1')
})

test('a spreadsheet is refused before sending, saying how to fix it', async () => {
  renderImports('/imports/new')
  await screen.findByRole('combobox', { name: 'Conta' })
  // o accept do input deixaria o userEvent ignorar o ficheiro; um browser deixa escolhê-lo
  fireEvent.change(screen.getByLabelText('Escolher ficheiro'), {
    target: { files: [new File(['PK'], 'movimentos.xlsx')] },
  })

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Este ficheiro não é um CSV')
  expect(alert).toHaveTextContent('movimentos.xlsx é uma folha de Excel.')
  await waitFor(() => expect(alert.parentElement).toHaveFocus())
  expect(screen.getByText('Nada foi guardado.')).toBeInTheDocument()
  expect(screen.getByText('Escolhe outro ficheiro')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Carregar e continuar' })).toBeDisabled()
  expect(uploadCalls()).toHaveLength(0)
})

test('the file can be removed before uploading', async () => {
  renderImports('/imports/new')
  await screen.findByRole('combobox', { name: 'Conta' })
  await userEvent.upload(screen.getByLabelText('Escolher ficheiro'), csv())
  await userEvent.click(screen.getByRole('button', { name: 'Retirar extrato_cgd_marco_2026.csv' }))
  expect(screen.queryByText('extrato_cgd_marco_2026.csv')).toBeNull()
  expect(screen.getByRole('button', { name: 'Carregar e continuar' })).toBeDisabled()
})

test('shows the API rejection in Portuguese and keeps nothing', async () => {
  upload = () => {
    throw new ApiError({
      title: 'Unprocessable Content',
      status: 422,
      code: 'FILE_BINARY',
      detail: 'The request contains invalid fields.',
      errors: { file: ['The mime type of the file is invalid ("application/pdf").'] },
    })
  }
  renderImports('/imports/new')
  await screen.findByRole('combobox', { name: 'Conta' })
  await userEvent.upload(screen.getByLabelText('Escolher ficheiro'), csv('extrato.csv'))
  await userEvent.click(screen.getByRole('button', { name: 'Carregar e continuar' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Este ficheiro não é um CSVextrato.csv não é um ficheiro de texto CSV.',
  )
  expect(screen.queryByText('extrato.csv', { exact: true })).toBeNull()
  expect(screen.getByTestId('location')).toHaveTextContent('/imports/new')
})

test('EMAIL_NOT_VERIFIED explains that the email must be confirmed first', async () => {
  upload = () => {
    throw new ApiError({ title: 'Forbidden', status: 403, code: 'EMAIL_NOT_VERIFIED' })
  }
  renderImports('/imports/new')
  await screen.findByRole('combobox', { name: 'Conta' })
  await userEvent.upload(screen.getByLabelText('Escolher ficheiro'), csv())
  await userEvent.click(screen.getByRole('button', { name: 'Carregar e continuar' }))
  expect(await screen.findByText('Primeiro, confirma o teu email')).toBeInTheDocument()
})

test('an expired CSRF token is not the email screen: it asks to reload, keeping the file', async () => {
  upload = () => {
    throw new ApiError({ title: 'Forbidden', status: 403, code: 'CSRF_INVALID' })
  }
  renderImports('/imports/new')
  await screen.findByRole('combobox', { name: 'Conta' })
  await userEvent.upload(screen.getByLabelText('Escolher ficheiro'), csv())
  await userEvent.click(screen.getByRole('button', { name: 'Carregar e continuar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('A tua sessão expirou')
  expect(screen.queryByText('Primeiro, confirma o teu email')).toBeNull()
  expect(screen.getByText('extrato_cgd_marco_2026.csv')).toBeInTheDocument()
})

test('without a confirmed email, asks for it; "Já confirmei" checks the session again', async () => {
  session = me({ emailVerified: false })
  renderImports('/imports/new')
  expect(await screen.findByText('Primeiro, confirma o teu email')).toBeInTheDocument()
  expect(screen.getByText(/Enviámos um link para ana\.silva@example\.test/)).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Passos' })).toBeNull()

  session = me()
  await userEvent.click(screen.getByRole('button', { name: 'Já confirmei' }))
  expect(await screen.findByRole('button', { name: 'Carregar e continuar' })).toBeInTheDocument()
})

test('with several accounts, the person chooses one', async () => {
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path === '/me') return session as never
    if (path.startsWith('/accounts')) {
      return [...accounts, { ...accounts[0], id: 'a2', name: 'Cartão de crédito' }] as never
    }
    throw new Error(`Unexpected request: ${path}`)
  })
  renderImports('/imports/new')
  const account = await screen.findByRole('combobox', { name: 'Conta' })
  expect(account).toHaveTextContent('Escolhe a conta')
  await userEvent.upload(screen.getByLabelText('Escolher ficheiro'), csv())
  expect(screen.getByRole('button', { name: 'Carregar e continuar' })).toBeDisabled()

  await userEvent.click(account)
  await userEvent.click(await screen.findByRole('option', { name: 'Cartão de crédito' }))
  expect(screen.getByRole('button', { name: 'Carregar e continuar' })).toBeEnabled()
})

test('TOO_MANY_COLUMNS is a file problem: the message shows and the file is removed', async () => {
  upload = () => {
    throw new ApiError({
      title: 'Unprocessable Content',
      status: 422,
      code: 'TOO_MANY_COLUMNS',
      detail: 'The file has more than 100 columns.',
    })
  }
  renderImports('/imports/new')
  await screen.findByRole('combobox', { name: 'Conta' })
  await userEvent.upload(screen.getByLabelText('Escolher ficheiro'), csv())
  await userEvent.click(screen.getByRole('button', { name: 'Carregar e continuar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'O ficheiro tem demasiadas colunas (máximo 100). Confirma que é o extrato do banco.',
  )
  expect(screen.queryByText('extrato_cgd_marco_2026.csv')).toBeNull()
})
