import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { Toaster } from '@/components/ui/sonner'
import { refreshCsrfToken } from '@/lib/api'
import { ThemeProvider } from '@/lib/ThemeProvider'
import { onSessionExpired, queryClient } from '@/lib/query-client'
import { router } from '@/router'
import './index.css'

onSessionExpired((to) => void router.navigate(to, { replace: true }))

// O token CSRF é pedido antes de montar a app, para os primeiros POST já o levarem.
refreshCsrfToken()
  .catch(() => {
    /* API em baixo: os pedidos de leitura funcionam na mesma */
  })
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <RouterProvider router={router} />
            <Toaster />
          </ThemeProvider>
        </QueryClientProvider>
      </StrictMode>,
    )
  })
