import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { TextField } from '@/components/TextField'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { Notice } from '@/features/auth/Notice'
import { deleteAccountSchema, type DeleteAccountValues } from '@/features/auth/schemas'
import { endSession } from '@/features/auth/useSession'
import { apiFetch, ApiError, waitText } from '@/lib/api'
import { CardTitle } from './CardTitle'

/** O formulário vive dentro do diálogo: ao fechar, a palavra-passe escrita desaparece. */
function DeleteAccountForm() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const form = useForm<DeleteAccountValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: '' },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await apiFetch('/me', { method: 'DELETE', body: JSON.stringify(values) })
    } catch (e) {
      if (e instanceof ApiError && e.problem.status === 429) {
        form.setError('root', { message: `Demasiadas tentativas. ${waitText(e.retryAfter)}` })
      } else {
        applyApiErrors(form, e, 'Não foi possível apagar a conta. Tenta de novo.')
      }
      return
    }
    // primeiro sai da página privada: sem sessão, ela mandava para o login com o caminho de volta
    await navigate('/login', { replace: true })
    await endSession(qc)
    toast.success('A tua conta e os teus dados foram apagados.')
  })

  const { root } = form.formState.errors
  const busy = form.formState.isSubmitting

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {root?.message && <Notice tone="error">{root.message}</Notice>}
      <TextField
        form={form}
        name="password"
        label="Palavra-passe"
        type="password"
        autoComplete="current-password"
      />
      <AlertDialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        <AlertDialogCancel type="button" disabled={busy}>
          Cancelar
        </AlertDialogCancel>
        <Button type="submit" variant="destructive" disabled={busy}>
          {busy ? 'A apagar…' : 'Apagar tudo'}
        </Button>
      </AlertDialogFooter>
    </form>
  )
}

/** "Apagar conta": tudo de uma vez e sem volta atrás, com a palavra-passe a confirmar. */
export function DeleteAccountCard() {
  const [open, setOpen] = useState(false)

  return (
    <Card className="gap-4 px-5 py-5">
      <CardTitle
        title="Apagar conta"
        description="Apaga a tua conta e todos os teus dados, sem volta atrás."
      />
      <Button variant="destructive" className="w-full" onClick={() => setOpen(true)}>
        Apagar a minha conta
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent className="gap-4 p-6 sm:max-w-sm">
          <AlertDialogHeader className="place-items-start text-left">
            <AlertDialogTitle className="text-xl font-semibold">
              Apagar a tua conta?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-left">
              Se quiseres guardar os teus dados, exporta-os primeiro em "Os teus dados".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Notice tone="error">
            Contas, transações, orçamentos, objetivos e importações são apagados já. Não é possível
            recuperar nada.
          </Notice>
          <DeleteAccountForm />
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
