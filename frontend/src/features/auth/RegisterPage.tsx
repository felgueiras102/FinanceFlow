import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { apiFetch, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AuthLayout } from './AuthLayout'
import { AuthLink } from './AuthLink'
import { Notice } from './Notice'
import { PasswordStrength } from './PasswordStrength'
import { TextField } from '@/components/TextField'
import { applyApiErrors } from './apply-api-errors'
import { registerSchema, type RegisterValues } from './schemas'

export function RegisterPage() {
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      password: '',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      locale: navigator.language,
    },
  })
  const password = useWatch({ control: form.control, name: 'password' })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await apiFetch('/auth/register', { method: 'POST', body: JSON.stringify(values) })
      setRegisteredEmail(values.email)
    } catch (e) {
      const status = e instanceof ApiError ? e.problem.status : null
      if (status === 409) {
        form.setError('email', { message: 'Já existe uma conta com este email.' })
      } else if (status === 429) {
        form.setError('root', { message: 'Demasiados pedidos. Tenta novamente mais tarde.' })
      } else {
        applyApiErrors(form, e)
      }
    }
  })

  if (registeredEmail) {
    return (
      <AuthLayout
        title="Confirma o teu email"
        description={`Enviámos um link para ${registeredEmail}. Abre-o para confirmares que o email é teu.`}
      >
        <Notice tone="info">
          Já podes usar a FinanceFlow. Só precisas do email confirmado para importar extratos e
          exportar dados.
        </Notice>
        <Button asChild className="w-full">
          <Link to="/login">Entrar</Link>
        </Button>
      </AuthLayout>
    )
  }

  const { root, locale, ...fieldErrors } = form.formState.errors
  // O locale não tem campo, por isso o erro dele aparece no aviso geral.
  const formError = root?.message ?? locale?.message
  const invalidFields = Object.keys(fieldErrors).length

  return (
    <AuthLayout
      title="Criar conta"
      description="Só precisamos do email e de uma palavra-passe forte."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError ? (
          <Notice tone="error">{formError}</Notice>
        ) : (
          invalidFields > 0 && (
            <Notice tone="error">
              {invalidFields === 1
                ? 'Corrige o campo assinalado.'
                : `Corrige os ${invalidFields} campos assinalados.`}
            </Notice>
          )
        )}
        {/* Editável: alguns browsers devolvem nomes antigos que a API recusa. */}
        <TextField form={form} name="timezone" label="Fuso horário" />
        <TextField form={form} name="email" label="Email" type="email" autoComplete="email" />
        <TextField
          form={form}
          name="password"
          label="Palavra-passe"
          type="password"
          autoComplete="new-password"
        />
        <PasswordStrength password={password} />
        <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
          Criar conta
        </Button>
      </form>
      <p className="text-center text-[0.8125rem] text-muted-foreground">
        Já tens conta? <AuthLink to="/login">Entrar</AuthLink>
      </p>
    </AuthLayout>
  )
}
