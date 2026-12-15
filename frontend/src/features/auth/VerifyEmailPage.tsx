import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router'
import { apiFetch, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AuthLayout } from './AuthLayout'
import { Notice } from './Notice'

export function VerifyEmailPage() {
  const [state, setState] = useState<'pending' | 'ok' | 'invalid' | 'error'>('pending')
  const { search } = useLocation()
  const qc = useQueryClient()
  const started = useRef(false) // o StrictMode corre o efeito duas vezes em dev

  useEffect(() => {
    if (started.current) return
    started.current = true
    // A query string segue tal como chegou: a assinatura cobre-a por inteiro.
    apiFetch('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ query: search.slice(1) }),
    })
      .then(() => {
        setState('ok')
        void qc.invalidateQueries({ queryKey: ['me'] })
      })
      .catch((e: unknown) =>
        setState(e instanceof ApiError && e.problem.status === 400 ? 'invalid' : 'error'),
      )
  }, [qc, search])

  if (state === 'pending') {
    return <AuthLayout title="A confirmar o email…" description="Só demora um momento." />
  }
  if (state === 'ok') {
    return (
      <AuthLayout title="Email confirmado" description="Obrigado. A tua conta está completa.">
        <Notice tone="success">Já podes importar extratos CSV e exportar os teus dados.</Notice>
        <Button asChild className="w-full">
          <Link to="/">Ir para o painel</Link>
        </Button>
      </AuthLayout>
    )
  }
  return (
    <AuthLayout
      title="Não foi possível confirmar"
      description={
        state === 'invalid'
          ? 'O link expirou ou não está completo.'
          : 'Não conseguimos falar com a API.'
      }
    >
      <Notice tone="error">
        {state === 'invalid'
          ? 'Confirma que abriste o link inteiro, tal como vem no email. A tua conta continua a funcionar.'
          : 'Recarrega a página para tentares outra vez.'}
      </Notice>
      <Button asChild variant="outline" className="w-full">
        <Link to="/">Ir para o painel</Link>
      </Button>
    </AuthLayout>
  )
}
