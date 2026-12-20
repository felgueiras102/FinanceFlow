import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Notice } from '@/features/auth/Notice'
import { waitText } from '@/lib/api'
import { useRequestPasswordLink } from './api'
import { CardTitle } from './CardTitle'

/**
 * "Palavra-passe" (Figma "Perfil"). Sem formulário com a palavra-passe atual: usa o mesmo link da
 * recuperação, o que também confirma que a pessoa tem acesso ao email.
 */
export function PasswordCard({ email }: { email: string }) {
  const request = useRequestPasswordLink()
  const error = request.error

  return (
    <Card className="gap-4 px-5 py-5">
      <CardTitle title="Palavra-passe" description="Mínimo de 12 caracteres." />
      <Notice tone="info">
        Enviamos um link para o teu email. Quando mudares a palavra-passe, todas as sessões
        terminam.
      </Notice>
      {request.isSuccess ? (
        <p role="status" className="text-right text-sm font-medium text-sucesso-texto">
          Enviámos um link para {email}.
        </p>
      ) : (
        <div className="flex flex-col items-end gap-2">
          <Button
            variant="outline"
            onClick={() => request.mutate(email)}
            disabled={request.isPending}
          >
            {request.isPending ? 'A enviar…' : 'Enviar link para mudar'}
          </Button>
          {error && (
            <p role="alert" className="text-xs text-erro-texto">
              {error.problem.status === 429
                ? `Já pediste vários links. ${waitText(error.retryAfter)}`
                : 'Não foi possível enviar o link. Tenta de novo.'}
            </p>
          )}
        </div>
      )}
    </Card>
  )
}
