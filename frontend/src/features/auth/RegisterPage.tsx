import { useMemo, useState } from 'react'
import { useForm, useWatch, type Control } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { apiFetch, ApiError, waitText } from '@/lib/api'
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

/**
 * O idioma do browser, só se for simples ("pt", "pt-PT", "es-419"). A API recusa os outros
 * ("C", "pt-PT-u-hc-h12"), e o campo não aparece na página: não havia como o corrigir.
 */
const browserLocale = () =>
  /^[a-z]{2,3}(-([a-z]{2}|\d{3}))?$/i.test(navigator.language) ? navigator.language : 'pt-PT'

/**
 * A força da palavra-passe, a cada tecla. Num componente à parte: assim só ele se volta a desenhar,
 * e não a página com a lista dos fusos horários.
 */
function WatchedStrength({ control }: { control: Control<RegisterValues> }) {
  return <PasswordStrength password={useWatch({ control, name: 'password' })} />
}

const register = (values: RegisterValues) =>
  apiFetch<unknown>('/auth/register', { method: 'POST', body: JSON.stringify(values) })

/**
 * Depois do registo. A API responde o mesmo a um email novo e a um que já tem conta: só o email
 * recebido o diz. Registar outra vez os mesmos dados volta a enviar o link.
 */
function CheckYourEmail({ values }: { values: RegisterValues }) {
  const resend = useMutation({ mutationFn: () => register(values) })
  const error = resend.error

  return (
    <AuthLayout
      title="Confirma o teu email"
      description={`Enviámos um email para ${values.email}. Abre o link que lá está para poderes entrar.`}
    >
      <Notice tone="info">
        O link serve durante 1 hora. Se não o vires, procura também no spam.
      </Notice>
      {error && (
        <Notice tone="error">
          {error.problem.status === 429
            ? `Já pediste vários emails. ${waitText(error.retryAfter)}`
            : 'Não foi possível enviar o email. Tenta de novo.'}
        </Notice>
      )}
      <Button
        variant="outline"
        className="w-full"
        disabled={resend.isPending || resend.isSuccess}
        onClick={() => resend.mutate()}
      >
        {resend.isSuccess ? 'Email enviado' : 'Enviar outra vez'}
      </Button>
      <p className="text-center text-[0.8125rem] text-muted-foreground">
        Já confirmaste? <AuthLink to="/login">Entrar</AuthLink>
      </p>
    </AuthLayout>
  )
}

export function RegisterPage() {
  const [registered, setRegistered] = useState<RegisterValues | null>(null)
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
      locale: browserLocale(),
    },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await register(values)
      setRegistered(values)
    } catch (e) {
      const status = e instanceof ApiError ? e.problem.status : null
      if (status === 429) {
        form.setError('root', { message: 'Demasiados pedidos. Tenta novamente mais tarde.' })
      } else {
        applyApiErrors(form, e)
      }
    }
  })

  if (registered) return <CheckYourEmail values={registered} />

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
          <Notice tone="error">
            <span className="font-medium">{formError}</span>
          </Notice>
        ) : (
          invalidFields > 0 && (
            <Notice tone="error">
              <span className="font-medium">
                {invalidFields === 1
                  ? 'Corrige o campo assinalado.'
                  : `Corrige os ${invalidFields} campos assinalados.`}
              </span>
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
