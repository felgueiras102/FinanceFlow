import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderWithProviders } from '@/features/auth/test-utils'
import { apiFetch, ApiError } from '@/lib/api'
import { DeleteAccountCard } from './DeleteAccountCard'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
  refreshCsrfToken: vi.fn().mockResolvedValue(undefined),
}))

beforeEach(() => {
  vi.mocked(apiFetch).mockReset()
})

async function openDialog() {
  renderWithProviders(
    <Routes>
      <Route path="/profile" element={<DeleteAccountCard />} />
      <Route path="/login" element={<p>Página de login</p>} />
    </Routes>,
    '/profile',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Apagar a minha conta' }))
  return within(await screen.findByRole('alertdialog'))
}

test('warns that it cannot be undone and asks for the password', async () => {
  const dialog = await openDialog()

  expect(dialog.getByText(/não é possível recuperar/i)).toBeInTheDocument()
  expect(dialog.getByText(/exporta-os primeiro/i)).toBeInTheDocument()
  await userEvent.click(dialog.getByRole('button', { name: 'Apagar tudo' }))
  expect(await dialog.findByText('Indica a palavra-passe.')).toBeInTheDocument()
  expect(apiFetch).not.toHaveBeenCalled()
})

test('deletes the account and goes to the login', async () => {
  vi.mocked(apiFetch).mockResolvedValue(undefined)
  const dialog = await openDialog()
  await userEvent.type(dialog.getByLabelText('Palavra-passe'), 'a-minha-palavra')
  await userEvent.click(dialog.getByRole('button', { name: 'Apagar tudo' }))

  expect(await screen.findByText('Página de login')).toBeInTheDocument()
  expect(apiFetch).toHaveBeenCalledWith('/me', {
    method: 'DELETE',
    body: JSON.stringify({ password: 'a-minha-palavra' }),
  })
})

test.each([
  [
    new ApiError({ title: 'x', status: 422, errors: { password: ['Wrong password.'] } }),
    'A palavra-passe não está certa.',
  ],
  [new ApiError({ title: 'x', status: 429 }), /Demasiadas tentativas/],
  [new ApiError({ title: 'x', status: 500 }), 'Não foi possível apagar a conta. Tenta de novo.'],
])('keeps the account and explains the error (%#)', async (error, message) => {
  vi.mocked(apiFetch).mockRejectedValue(error)
  const dialog = await openDialog()
  await userEvent.type(dialog.getByLabelText('Palavra-passe'), 'errada')
  await userEvent.click(dialog.getByRole('button', { name: 'Apagar tudo' }))

  expect(await dialog.findByText(message)).toBeInTheDocument()
  expect(screen.queryByText('Página de login')).not.toBeInTheDocument()
})

test('closing the dialog forgets the password', async () => {
  const dialog = await openDialog()
  await userEvent.type(dialog.getByLabelText('Palavra-passe'), 'segredo')
  await userEvent.click(dialog.getByRole('button', { name: 'Cancelar' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())

  await userEvent.click(screen.getByRole('button', { name: 'Apagar a minha conta' }))
  expect(
    within(await screen.findByRole('alertdialog')).getByLabelText('Palavra-passe'),
  ).toHaveValue('')
})
