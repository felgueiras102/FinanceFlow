import { Skeleton } from '@/components/ui/skeleton'
import { useSession } from '@/features/auth/useSession'
import { useFormat } from '@/lib/useFormat'
import { AccountCard } from './AccountCard'
import { DataExportCard } from './DataExportCard'
import { DeleteAccountCard } from './DeleteAccountCard'
import { PasswordCard } from './PasswordCard'
import { PreferencesCard } from './PreferencesCard'
import { SessionsCard } from './SessionsCard'

/**
 * Perfil (Figma "Perfil"): a conta e a verificação do email, as preferências, a palavra-passe
 * (por link), as sessões ativas, a exportação dos dados e apagar a conta. Abre-se no menu do utilizador.
 */
export function ProfilePage() {
  const { data: me } = useSession()
  const { locale, timeZone } = useFormat()

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Perfil</h1>
        <p className="text-sm text-muted-foreground">
          O teu acesso, as tuas sessões e os teus dados
        </p>
      </header>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,27.5rem)]">
        <div className="grid gap-4">
          {me ? (
            <>
              <AccountCard me={me} locale={locale} />
              <PreferencesCard me={me} />
              <PasswordCard email={me.email} />
            </>
          ) : (
            <Skeleton role="status" aria-label="A carregar…" className="h-64 rounded-xl" />
          )}
        </div>
        <div className="grid gap-4">
          <SessionsCard locale={locale} timeZone={timeZone} />
          <DataExportCard />
          <DeleteAccountCard />
        </div>
      </div>
    </section>
  )
}
