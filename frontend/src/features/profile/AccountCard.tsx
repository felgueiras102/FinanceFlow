import { DotBadge } from '@/components/DotBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { initials } from '@/features/auth/initials'
import type { Me } from '@/features/auth/useSession'
import { waitText } from '@/lib/api'
import { monthName } from '@/lib/format'
import { useResendVerification } from './api'
import { NameForm } from './NameForm'
import { CardTitle } from './CardTitle'

/** "Conta" (Figma "Perfil"): o email, desde quando existe, e se está verificado. */
export function AccountCard({ me, locale }: { me: Me; locale: string }) {
  const resend = useResendVerification()
  const error = resend.error
  const created = me.createdAt.slice(0, 10)

  return (
    <Card className="gap-4 px-5 py-5">
      <CardTitle title="Conta" description="Os dados com que entras na FinanceFlow." />
      <div className="flex flex-wrap items-center gap-4">
        <span
          aria-hidden="true"
          className="grid size-16 shrink-0 place-items-center rounded-full bg-accent font-heading text-2xl font-semibold text-accent-foreground"
        >
          {initials(me.name, me.email)}
        </span>
        {/* o email parte-se em vez de cortar; sem espaço, o distintivo passa para baixo */}
        <div className="min-w-48 flex-1">
          <p className="text-base font-semibold break-all">{me.name ?? me.email}</p>
          {me.name && <p className="text-sm break-all text-muted-foreground">{me.email}</p>}
          <p className="text-[0.8125rem] text-muted-foreground">
            Conta criada em {monthName(created, locale, 'long')} de {created.slice(0, 4)}
          </p>
        </div>
        {me.emailVerified ? (
          <DotBadge tone="success">Email verificado</DotBadge>
        ) : (
          <DotBadge tone="warning">Email por verificar</DotBadge>
        )}
      </div>
      <NameForm key={me.name ?? ''} name={me.name} />
      {!me.emailVerified && (
        <div className="space-y-2 border-t pt-4">
          <p className="text-sm text-muted-foreground">
            Abre o link que enviámos para {me.email}. Sem ele, não podes importar extratos nem
            exportar os teus dados.
          </p>
          <Button
            variant="outline"
            onClick={() => resend.mutate()}
            disabled={resend.isPending || resend.isSuccess}
          >
            {resend.isSuccess ? 'Link enviado' : 'Enviar link outra vez'}
          </Button>
          {error && (
            <p role="alert" className="text-xs text-erro-texto">
              {error.problem.status === 429
                ? `Já enviámos vários links. ${waitText(error.retryAfter)}`
                : 'Não foi possível enviar o link. Tenta de novo.'}
            </p>
          )}
        </div>
      )}
    </Card>
  )
}
