import { useEffect } from 'react'
import { Outlet, useMatches } from 'react-router'

const APP = 'FinanceFlow'

/** "Transações · FinanceFlow": o título da rota mais funda que o tenha, para o separador e os leitores de ecrã. */
function documentTitle(title?: string): string {
  return title ? `${title} · ${APP}` : APP
}

export function DocumentTitle() {
  const matches = useMatches()
  const title = matches
    .map((m) => (m.handle as { title?: string } | undefined)?.title)
    .findLast(Boolean)

  useEffect(() => {
    document.title = documentTitle(title)
  }, [title])

  return <Outlet />
}
