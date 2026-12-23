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
      <AuthLayout title="Email confirmado" description="Obrigado. A tua conta está pronta.">
        <Notice tone="success">Entra com o email e a palavra-passe que escolheste.</Notice>
        <Button asChild className="w-full">
          <Link to="/">Entrar</Link>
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
          ? 'Se já confirmaste, entra normalmente. Se não, cria a conta outra vez com o mesmo email: enviamos-te um link novo.'
          : 'Recarrega a página para tentares outra vez.'}
      </Notice>
      {state === 'invalid' && (
        <Button asChild className="w-full">
          <Link to="/register">Pedir outro link</Link>
        </Button>
      )}
      <Button asChild variant="outline" className="w-full">
        <Link to="/">Entrar</Link>
      </Button>
    </AuthLayout>
  )
}
