import { Monitor, Smartphone } from 'lucide-react'
import { DotBadge } from '@/components/DotBadge'
import { ErrorState, TableSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useEndSession, useSessions } from './api'
import { CardTitle } from './CardTitle'
import { deviceName, isMobile, sortSessions, whenText } from './sessions'

type Props = { locale: string; timeZone?: string }

/** "Sessões ativas" (Figma "Perfil"). A atual não se termina aqui: para essa existe "Sair". */
export function SessionsCard({ locale, timeZone }: Props) {
  const { data, isError, isFetching, refetch } = useSessions()
  const end = useEndSession()

  function content() {
    if (!data) {
      return isError && !isFetching ? (
        <ErrorState what="as sessões" onRetry={() => void refetch()} />
      ) : (
        <TableSkeleton rows={3} />
      )
    }
    return (
      <ul className="divide-y border-t">
        {sortSessions(data).map((session) => {
          const name = deviceName(session.userAgent)
          const Icon = isMobile(session.userAgent) ? Smartphone : Monitor
          const ending = end.isPending && end.variables === session.id
          return (
            <li key={session.id} className="flex items-center gap-3 py-3">
              <span className="grid size-[2.125rem] shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.8125rem] font-medium">{name}</p>
                <p className="text-xs text-muted-foreground">
                  {session.current
                    ? `Iniciada ${whenText(session.createdAt, locale, timeZone)}`
                    : `Último acesso ${whenText(session.lastSeenAt, locale, timeZone)}`}
                </p>
              </div>
              {session.current ? (
                <DotBadge tone="success">Esta sessão</DotBadge>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-sm text-texto-destaque"
                  aria-label={`Terminar a sessão em ${name}`}
                  disabled={ending}
                  onClick={() => end.mutate(session.id)}
                >
                  {ending ? 'A terminar…' : 'Terminar'}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <Card className="gap-3 px-5 py-5">
      <CardTitle title="Sessões ativas" description="Termina as que não reconheces." />
      {content()}
    </Card>
  )
}
