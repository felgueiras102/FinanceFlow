import { DotBadge } from '@/components/DotBadge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { initials } from '@/features/auth/initials'
import { useSession } from '@/features/auth/useSession'
import { useFormat } from '@/lib/useFormat'
import { monthName } from '@/lib/format'
import { DataExportCard } from './DataExportCard'

/**
 * Perfil (Figma "Perfil"): a conta e a exportação dos dados (#60). As sessões ativas e a
 * mudança de palavra-passe do Figma ainda não têm API, por isso não aparecem.
 */
export function ProfilePage() {
  const { data: me } = useSession()
  const { locale } = useFormat()

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Perfil</h1>
        <p className="text-sm text-muted-foreground">
          O teu acesso, as tuas sessões e os teus dados
        </p>
      </header>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <Card className="gap-4 px-5 py-5">
          <div>
            <h2 className="font-heading text-lg font-semibold">Conta</h2>
            <p className="text-xs text-muted-foreground">Os dados com que entras na FinanceFlow.</p>
          </div>
          {me ? (
            <div className="flex flex-wrap items-center gap-4">
              <span
                aria-hidden="true"
                className="grid size-14 shrink-0 place-items-center rounded-full bg-accent font-heading text-lg font-semibold text-accent-foreground"
              >
                {initials(me.email)}
              </span>
              {/* o email parte-se em vez de cortar; sem espaço, o distintivo passa para baixo */}
              <div className="min-w-48 flex-1">
                <p className="font-semibold break-all">{me.email}</p>
                {me.createdAt && (
                  <p className="text-xs text-muted-foreground">
                    Conta criada em {monthName(me.createdAt.slice(0, 10), locale, 'long')} de{' '}
                    {me.createdAt.slice(0, 4)}
                  </p>
                )}
              </div>
              {me.emailVerified ? (
                <DotBadge tone="success">Email verificado</DotBadge>
              ) : (
                <DotBadge tone="warning">Email por confirmar</DotBadge>
              )}
            </div>
          ) : (
            <Skeleton className="h-14" />
          )}
        </Card>
        <DataExportCard />
      </div>
    </section>
  )
}
