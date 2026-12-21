import { useMemo, useState } from 'react'
import { useForm, useWatch, type Control } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { apiFetch, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { SelectItem } from '@/components/ui/select'
import { SelectField } from '@/components/SelectField'
import { timeZones } from '@/features/settings/options'
import { AuthLayout } from './AuthLayout'
import { AuthLink } from './AuthLink'
import { Notice } from './Notice'
import { PasswordStrength } from './PasswordStrength'
import { TextField } from '@/components/TextField'
import { applyApiErrors } from './apply-api-errors'
import { registerSchema, type RegisterValues } from './schemas'
import { startSession } from './useSession'

/**
 * A força da palavra-passe, a cada tecla. Num componente à parte: assim só ele se volta a desenhar,
 * e não a página com a lista dos fusos horários.
 */
function WatchedStrength({ control }: { control: Control<RegisterValues> }) {
  return <PasswordStrength password={useWatch({ control, name: 'password' })} />
}

export function RegisterPage() {
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const qc = useQueryClient()
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  // os ~400 itens criados uma vez: a página volta a desenhar-se a cada tecla da palavra-passe
  const zoneItems = useMemo(
    () =>
      timeZones(browserZone).map((zone) => (
        <SelectItem key={zone} value={zone}>
          {zone}
        </SelectItem>
      )),
    [browserZone],
  )
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      timezone: browserZone,
      locale: navigator.language,
    },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await apiFetch('/auth/register', { method: 'POST', body: JSON.stringify(values) })
      // a API já abriu a sessão: falta o token CSRF novo e o utilizador em cache
      await startSession(qc).catch(() => {
        /* se falhar, o painel pede o login */
      })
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
          <Link to="/" replace>
            Continuar para o painel
          </Link>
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
        <SelectField form={form} name="timezone" label="Fuso horário">
          {zoneItems}
        </SelectField>
        <TextField
          form={form}
          name="name"
          label="Nome (opcional)"
          autoComplete="name"
          help="Só para te cumprimentarmos."
        />
        <TextField form={form} name="email" label="Email" type="email" autoComplete="email" />
        <TextField
          form={form}
          name="password"
          label="Palavra-passe"
          type="password"
          autoComplete="new-password"
        />
        <WatchedStrength control={form.control} />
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
