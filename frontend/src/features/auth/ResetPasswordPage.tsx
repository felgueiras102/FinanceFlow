import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { apiFetch, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AuthLayout } from './AuthLayout'
import { AuthLink } from './AuthLink'
import { Notice } from './Notice'
import { TextField } from '@/components/TextField'
import { applyApiErrors } from './apply-api-errors'
import { resetSchema, type ResetValues } from './schemas'
import { endSession } from './useSession'

export function ResetPasswordPage() {
  const token = useSearchParams()[0].get('token')
  const [expired, setExpired] = useState(false)
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirmPassword: '' },
  })
  const qc = useQueryClient()
  const navigate = useNavigate()

  const onSubmit = form.handleSubmit(async ({ password }) => {
    try {
      await apiFetch('/auth/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      })
      await endSession(qc) // a API revoga todas as sessões do utilizador
      toast.success('Palavra-passe alterada. Já podes entrar.')
      await navigate('/login', { replace: true })
    } catch (e) {
      const status = e instanceof ApiError ? e.problem.status : null
      if (status === 400) {
        setExpired(true)
      } else if (status === 429) {
        form.setError('root', { message: 'Demasiados pedidos. Tenta novamente mais tarde.' })
      } else {
        applyApiErrors(form, e)
      }
    }
  })

  if (!token || expired) {
    return (
      <AuthLayout
        title="Este link já não funciona"
        description="Pode ter expirado ou já ter sido usado."
      >
        <Notice tone="error">A palavra-passe não mudou. Pede um link novo para continuar.</Notice>
        <Button asChild className="w-full">
          <Link to="/forgot-password">Pedir um link novo</Link>
        </Button>
        <AuthLink to="/login">Voltar a entrar</AuthLink>
      </AuthLayout>
    )
  }

  const { root } = form.formState.errors

  return (
    <AuthLayout title="Nova palavra-passe" description="Escolhe uma que não uses noutros sites.">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {root?.message && <Notice tone="error">{root.message}</Notice>}
        <TextField
          form={form}
          name="password"
          label="Nova palavra-passe"
          type="password"
          autoComplete="new-password"
          help="Pelo menos 12 caracteres."
        />
        <TextField
          form={form}
          name="confirmPassword"
          label="Repetir palavra-passe"
          type="password"
          autoComplete="new-password"
        />
        <Notice tone="info">
          Ao guardar, a sessão termina em todos os dispositivos. Depois entras com a nova.
        </Notice>
        <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
          Guardar palavra-passe
        </Button>
      </form>
    </AuthLayout>
  )
}
