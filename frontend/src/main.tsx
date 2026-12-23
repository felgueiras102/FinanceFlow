import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { Toaster } from '@/components/ui/sonner'
import { refreshCsrfToken } from '@/lib/api'
import { ThemeProvider } from '@/lib/ThemeProvider'
import { onSessionExpired, queryClient } from '@/lib/query-client'
import { whenApiAnswers } from '@/lib/start'
import { WakingUp } from '@/components/WakingUp'
import { router } from '@/router'
import './index.css'

onSessionExpired((to) => void router.navigate(to, { replace: true }))

/**
 * As fontes da app (Fraunces nos títulos, Inter no resto), antes do primeiro render: sem isto, os
 * títulos aparecem por um instante na fonte do sistema e depois mudam. Nunca se espera mais de
 * 1,5 s: numa rede lenta, mais vale mostrar a app com a fonte do sistema.
 */
const fontsReady = Promise.race([
  Promise.all([
    document.fonts.load('600 1em "Fraunces Variable"'),
    document.fonts.load('400 1em "Inter Variable"'),
  ]),
  new Promise((resolve) => setTimeout(resolve, 1500)),
]).catch(() => {
  /* sem as fontes, a app abre na mesma */
})

// O token CSRF é pedido antes de montar a app, para os primeiros POST já o levarem.
const root = createRoot(document.getElementById('root')!)
const csrfReady = whenApiAnswers(refreshCsrfToken(), () => root.render(<WakingUp />))

void Promise.all([csrfReady, fontsReady]).finally(() => {
  root.render(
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
