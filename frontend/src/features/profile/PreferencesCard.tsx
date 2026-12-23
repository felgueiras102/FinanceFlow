import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import type { Me } from '@/features/auth/useSession'
import { localeLabel } from '@/features/settings/options'
import { currencyLabel } from '@/lib/format'
import { CardTitle } from './CardTitle'

/** "Preferências atuais" (Figma "Perfil"): só para ler; mudam-se nas Definições. */
export function PreferencesCard({ me }: { me: Me }) {
  const rows = [
    ['Idioma e formatos', localeLabel(me.locale)],
    ['Fuso horário', me.timezone],
    ['Moeda base', currencyLabel(me.baseCurrency, me.locale)],
  ]
  return (
    <Card className="gap-3 px-5 py-5">
      <CardTitle
        title="Preferências atuais"
        description={
          <>
            Alteram-se em{' '}
            <Link
              to="/settings"
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              Definições
            </Link>
            .
          </>
        }
      />
      <dl className="divide-y border-t text-[0.8125rem]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
