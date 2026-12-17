import { money } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Account } from './types'

/**
 * Quanto do limite do cartão já foi usado. Só informativo: a API deixa passar o limite,
 * e aqui avisa-se por escrito, não só pela cor.
 */
export function CreditUsage({ account, locale }: { account: Account; locale: string }) {
  const { creditLimit, creditUsed, creditAvailable } = account
  if (!creditLimit || !creditUsed || !creditAvailable) return null

  // Number só para a percentagem; os valores mostrados são os da API.
  const pct = Math.round((Number(creditUsed) / Number(creditLimit)) * 100)
  const over = Number(creditAvailable) < 0
  const format = (value: string) => money(value, locale, account.currency)

  return (
    <div className="mt-3 space-y-1.5">
      <progress
        max={100}
        value={Math.min(pct, 100)}
        aria-label={`Limite usado de ${account.name}`}
        className={cn(
          'block h-1.5 w-full appearance-none overflow-hidden rounded-full',
          '[&::-webkit-progress-bar]:bg-muted',
          over
            ? '[&::-moz-progress-bar]:bg-erro-texto [&::-webkit-progress-value]:bg-erro-texto'
            : '[&::-moz-progress-bar]:bg-primary [&::-webkit-progress-value]:bg-primary',
          'bg-muted',
        )}
      />
      <p className="text-xs text-muted-foreground tabular-nums">
        {format(creditUsed)} de {format(creditLimit)} · {pct} %
        {over && <strong className="font-semibold text-erro-texto"> · Limite ultrapassado</strong>}
      </p>
    </div>
  )
}
