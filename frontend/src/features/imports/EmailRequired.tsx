import { Mail } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Notice } from '@/features/auth/Notice'
import { useSession } from '@/features/auth/useSession'

/**
 * Figma "Importar sem email confirmado" (a API responde 403): diz o que falta fazer.
 * "Já confirmei" volta a pedir a sessão; quem já confirmou segue para o passo 1.
 */
export function EmailRequired({ onVerified }: { onVerified: () => void }) {
  const { data: me, refetch, isFetching } = useSession()

  async function check() {
    const { data } = await refetch()
    if (data?.emailVerified) onVerified()
    else toast.error('Ainda não vemos o email confirmado. Abre o link que te enviámos.')
  }

  return (
    <div className="space-y-4">
      <Card className="px-6">
        <EmptyState
          icon={Mail}
          narrow
          title="Primeiro, confirma o teu email"
          description={`Enviámos um link para ${me?.email ?? 'o teu email'} quando criaste a conta. Abre-o e volta aqui para importares o extrato.`}
          action={
            <Button variant="outline" onClick={() => void check()} disabled={isFetching}>
              Já confirmei
            </Button>
          }
        />
      </Card>
      <Notice tone="info">
        Também precisas do email confirmado para exportares os teus dados. Tudo o resto já funciona.
      </Notice>
    </div>
  )
}
