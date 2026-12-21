import { Card } from '@/components/ui/card'
import { money } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Account } from './types'

/**
 * "Saldo por conta" (Figma "Contas"): cada conta ativa com uma barra do tamanho do saldo, a maior
 * cheia. Os saldos negativos ficam a vermelho, com o sinal escrito.
 */
export function BalanceByAccount({ accounts, locale }: { accounts: Account[]; locale: string }) {
  const active = accounts
    .filter((account) => !account.archived)
    .sort((a, b) => Number(b.balance) - Number(a.balance))
  if (active.length === 0) return null
  const largest = Math.max(...active.map((account) => Math.abs(Number(account.balance))))

  return (
    <Card aria-labelledby="balance-by-account" className="gap-4 px-4">
      <div>
        <h2 id="balance-by-account" className="text-lg font-semibold">
          Saldo por conta
        </h2>
        <p className="text-xs text-muted-foreground">
          Calculado a partir das transações (nunca guardado)
        </p>
      </div>
      <dl className="space-y-3">
        {active.map((account) => {
          const value = Number(account.balance)
          const share = largest > 0 ? (Math.abs(value) * 100) / largest : 0
          return (
            <div
              key={account.id}
              className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm"
            >
              <dt className="truncate">{account.name}</dt>
              <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
                <span
                  className={cn(
                    'block h-full rounded-full',
                    value < 0 ? 'bg-erro-texto' : 'bg-primary',
                  )}
                  // uma conta com saldo tem sempre um traço visível
                  style={{ width: `${value === 0 ? 0 : Math.max(share, 2)}%` }}
                />
              </span>
              <dd
                className={cn(
                  'text-right font-medium tabular-nums',
                  value < 0 && 'text-erro-texto',
                )}
              >
                {money(account.balance, locale, account.currency)}
              </dd>
            </div>
          )
        })}
      </dl>
    </Card>
  )
}
