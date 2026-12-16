import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { apiFetch, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AuthLayout } from './AuthLayout'
import { AuthLink } from './AuthLink'
import { Notice } from './Notice'
import { TextField } from '@/components/TextField'
import { applyApiErrors } from './apply-api-errors'
import { forgotSchema, type ForgotValues } from './schemas'

export function ForgotPasswordPage() {
  const form = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  })
  const { errors, isSubmitting, isSubmitSuccessful: sent } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await apiFetch('/auth/password-reset/request', {
        method: 'POST',
        body: JSON.stringify(values),
      })
      if (sent) toast.success('Pedido enviado outra vez.')
    } catch (e) {
      if (e instanceof ApiError && e.problem.status === 429) {
        form.setError('root', { message: 'Demasiados pedidos. Tenta novamente mais tarde.' })
      } else {
        applyApiErrors(form, e)
      }
    }
  })

  if (sent) {
    return (
      // A mesma mensagem para todos: não revela se a conta existe.
      <AuthLayout
        title="Vê o teu email"
        description={`Se houver uma conta com ${form.getValues('email')}, vais receber um link para mudar a palavra-passe.`}
      >
        <Notice tone="info">
          O link funciona uma só vez e dura 1 hora. Se não o encontrares, procura no spam.
        </Notice>
        <Button
          variant="outline"
          className="w-full"
          disabled={isSubmitting}
          onClick={() => void onSubmit()}
        >
          Enviar outra vez
        </Button>
        <div className="flex flex-col items-start gap-3">
          <Button
            variant="link"
            className="h-auto p-0 text-[0.8125rem] text-texto-destaque"
            onClick={() => form.reset()}
          >
            Usar outro email
          </Button>
          <AuthLink to="/login">Voltar a entrar</AuthLink>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Recuperar palavra-passe"
      description="Escreve o email da tua conta. Enviamos um link para escolheres uma palavra-passe nova."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {errors.root?.message && <Notice tone="error">{errors.root.message}</Notice>}
        <TextField form={form} name="email" label="Email" type="email" autoComplete="email" />
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          Enviar link
        </Button>
      </form>
      <AuthLink to="/login">Voltar a entrar</AuthLink>
    </AuthLayout>
  )
}
