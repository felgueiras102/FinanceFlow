import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router'
import { apiFetch, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AuthLayout } from './AuthLayout'
import { AuthLink } from './AuthLink'
import { Notice } from './Notice'
import { TextField } from '@/components/TextField'
import { loginSchema, type LoginValues } from './schemas'
import { startSession } from './useSession'

function loginErrorMessage(error: unknown) {
  const status = error instanceof ApiError ? error.problem.status : null
  if (status === 401) return 'Email ou palavra-passe inválidos.'
  if (status === 429) return 'Demasiadas tentativas. Espera uns minutos e tenta outra vez.'
  return 'Não foi possível entrar. Tenta novamente.'
}

export function LoginPage() {
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })
  const qc = useQueryClient()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await apiFetch('/auth/login', { method: 'POST', body: JSON.stringify(values) })
      await startSession(qc)
      await navigate(from, { replace: true })
    } catch (e) {
      form.setError('root', { message: loginErrorMessage(e) })
    }
  })

  const { root } = form.formState.errors

  return (
    <AuthLayout
      title="Entrar"
      description="Bem-vindo de volta. Entra com o email e a palavra-passe."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {root?.message && <Notice tone="error">{root.message}</Notice>}
        <TextField form={form} name="email" label="Email" type="email" autoComplete="email" />
        <TextField
          form={form}
          name="password"
          label="Palavra-passe"
          type="password"
          autoComplete="current-password"
        />
        <div className="text-right">
          <AuthLink to="/forgot-password">Esqueceste-te?</AuthLink>
        </div>
        <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
          Entrar
        </Button>
      </form>
      <p className="text-center text-[0.8125rem] text-muted-foreground">
        Ainda não tens conta? <AuthLink to="/register">Criar conta</AuthLink>
      </p>
    </AuthLayout>
  )
}
