import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AppLayout } from '@/layouts/AppLayout'
import { apiFetch } from '@/lib/api'
import { ThemeProvider } from '@/lib/ThemeProvider'
import { NotFoundPage } from './NotFoundPage'
import { RouteError } from './RouteError'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(),
}))

function Broken(): never {
  throw new Error('segredo interno: SELECT * FROM users')
}

/** As rotas da app à volta do layout, como no router.tsx. */
function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <AppLayout />,
        errorElement: <RouteError fullPage />,
        children: [
          {
            errorElement: <RouteError />,
            children: [
              { index: true, element: <h1>Painel</h1> },
              { path: 'broken', element: <Broken /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
    { initialEntries: [url] },
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(apiFetch).mockResolvedValue({ email: 'ana.silva@example.test' })
  // o React e o router escrevem o erro na consola: aqui é esperado
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

test('an error in a page keeps the navigation and hides the details', async () => {
  renderAt('/broken')

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent(
    'Alguma coisa correu malOs teus dados estão guardados. Tenta recarregar a página.',
  )
  expect(within(alert).getByRole('button', { name: 'Recarregar' })).toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'Principal' })).toBeInTheDocument()
  expect(screen.queryByText(/segredo interno/)).not.toBeInTheDocument()
  expect(console.error).toHaveBeenCalled()
})

test('an address that does not exist shows the not found page inside the layout', async () => {
  renderAt('/nao/existe')

  expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
  expect(screen.getByText('Esta página não existe')).toBeInTheDocument()
  expect(
    screen.getByText('O endereço pode estar errado, ou o que procuras já não está aqui.'),
  ).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Voltar ao painel' })).toHaveAttribute('href', '/')
  expect(screen.getByRole('navigation', { name: 'Principal' })).toBeInTheDocument()
})
