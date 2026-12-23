import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { apiFetch, ApiError, waitText } from '@/lib/api'
import { returnPath } from '@/lib/session-expiry'
import { Button } from '@/components/ui/button'
import { AuthLayout } from './AuthLayout'
import { AuthLink } from './AuthLink'
import { Notice } from './Notice'
import { TextField } from '@/components/TextField'
import { loginSchema, type LoginValues } from './schemas'
import { startSession } from './useSession'

type Problem = { title?: string; message: string }

function loginProblem(error: unknown): Problem {
  const status = error instanceof ApiError ? error.problem.status : null
  if (status === 401) {
    // a API não distingue os casos: dizer que falta confirmar o email revelava que a conta existe
    return {
      message:
        'Email ou palavra-passe inválidos. Se acabaste de criar a conta, abre primeiro o link que te enviámos por email.',
    }
  }
  if (status === 429) {
    const retryAfter = error instanceof ApiError ? error.retryAfter : undefined
    return { title: 'Houve demasiadas tentativas', message: waitText(retryAfter) }
  }
  return { message: 'Não foi possível entrar. Tenta novamente.' }
}

export function LoginPage() {
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  })
  const qc = useQueryClient()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [params] = useSearchParams()
  const expired = params.has('expired')
  const [problem, setProblem] = useState<Problem | null>(null)
  // depois de um 429 com Retry-After, o formulário fica parado até ao fim da espera
  const [lockedFor, setLockedFor] = useState<number | null>(null)

  useEffect(() => {
    if (!lockedFor) return
    const timer = setTimeout(() => {
      setLockedFor(null)
      setProblem(null)
    }, lockedFor * 1000)
    return () => clearTimeout(timer)
  }, [lockedFor])

  const onSubmit = form.handleSubmit(async (values) => {
    setProblem(null)
    try {
      await apiFetch('/auth/login', { method: 'POST', body: JSON.stringify(values) })
      await startSession(qc)
      await navigate(returnPath(from), { replace: true })
    } catch (e) {
      setProblem(loginProblem(e))
      if (e instanceof ApiError && e.problem.status === 429 && e.retryAfter) {
        setLockedFor(e.retryAfter)
      }
    }
  })

  const locked = lockedFor !== null

  return (
    <AuthLayout
      title="Entrar"
      description="Bem-vindo de volta. Entra com o email e a palavra-passe."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {problem ? (
          <Notice tone="error" title={problem.title}>
            {problem.message}
          </Notice>
        ) : (
          expired && (
            <Notice tone="warning" title="A tua sessão terminou">
              Estiveste algum tempo sem atividade. Entra outra vez para continuares.
            </Notice>
          )
        )}
        <fieldset disabled={locked} className="space-y-4">
          <TextField form={form} name="email" label="Email" type="email" autoComplete="email" />
          <TextField
            form={form}
            name="password"
            label="Palavra-passe"
            type="password"
            autoComplete="current-password"
          />
        </fieldset>
        <div className="flex items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-[0.8125rem]">
            <span className="relative flex">
              <input
                type="checkbox"
                className="peer size-4 appearance-none rounded border border-input bg-card outline-none checked:border-primary checked:bg-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                disabled={locked}
                {...form.register('rememberMe')}
              />
              <Check
                aria-hidden="true"
                strokeWidth={3}
                className="pointer-events-none absolute inset-0.5 hidden size-3 text-primary-foreground peer-checked:block"
              />
            </span>
            Manter sessão iniciada
          </label>
          <AuthLink to="/forgot-password">Esqueceste-te?</AuthLink>
        </div>
        <Button type="submit" className="w-full" disabled={locked || form.formState.isSubmitting}>
          Entrar
        </Button>
      </form>
      <p className="text-center text-[0.8125rem] text-muted-foreground">
        Ainda não tens conta? <AuthLink to="/register">Criar conta</AuthLink>
      </p>
    </AuthLayout>
  )
}
