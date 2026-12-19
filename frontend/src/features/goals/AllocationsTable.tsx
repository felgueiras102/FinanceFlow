import { Card } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { Account } from '@/features/accounts/types'
import { useIsMobile } from '@/hooks/use-mobile'
import { money } from '@/lib/format'
import { cn } from '@/lib/utils'

const TITLE = 'Reservado e disponível por conta'

type Props = { accounts: Account[]; locale: string }

/** O sinal vem do Intl, por isso a cor não é a única pista de um disponível negativo. */
const availableClass = (account: Account) =>
  cn('font-semibold tabular-nums', account.warning ? 'text-erro-texto' : 'text-texto-destaque')

/**
 * Saldo, reservado e disponível (#48) das contas com reservas. As contribuições são reservas
 * virtuais: o saldo não muda, só o disponível.
 */
export function AllocationsTable({ accounts, locale }: Props) {
  const isMobile = useIsMobile()
  const rows = accounts.filter((a) => Number(a.allocated) > 0)
  if (rows.length === 0) return null
  const fmt = (account: Account, value: string) => money(value, locale, account.currency)

  return (
    <Card className="gap-4 px-5 py-5">
      <div>
        <h2 id="allocations-title" className="font-heading text-lg font-semibold">
          {TITLE}
        </h2>
        <p className="text-xs text-muted-foreground">
          As contribuições são reservas virtuais: não criam transações nem mudam o saldo.
        </p>
      </div>
      {isMobile ? (
        <ul aria-labelledby="allocations-title" className="divide-y">
          {rows.map((account) => (
            <li key={account.id} className="py-3 first:pt-0 last:pb-0">
              <p className="text-sm font-medium wrap-anywhere">{account.name}</p>
              <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <div className="text-muted-foreground tabular-nums">
                  <dt className="inline">Saldo </dt>
                  <dd className="inline">{fmt(account, account.balance)}</dd>
                </div>
                <div className="text-muted-foreground tabular-nums">
                  <dt className="inline">Reservado </dt>
                  <dd className="inline">{fmt(account, account.allocated)}</dd>
                </div>
                <div className={availableClass(account)}>
                  <dt className="inline">Disponível </dt>
                  <dd className="inline">{fmt(account, account.available)}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <Table aria-labelledby="allocations-title">
          <TableHeader className="sr-only">
            <TableRow>
              <TableHead>Conta</TableHead>
              <TableHead>Saldo</TableHead>
              <TableHead>Reservado</TableHead>
              <TableHead>Disponível</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((account) => (
              <TableRow key={account.id} className="hover:bg-transparent">
                <TableCell className="w-2/5 py-3 pl-0 font-medium whitespace-normal wrap-anywhere">
                  {account.name}
                </TableCell>
                {/* o cabeçalho só existe para os leitores de ecrã: o rótulo visível está na célula */}
                <TableCell className="py-3 text-muted-foreground tabular-nums">
                  <span aria-hidden="true">Saldo </span>
                  {fmt(account, account.balance)}
                </TableCell>
                <TableCell className="py-3 text-muted-foreground tabular-nums">
                  <span aria-hidden="true">Reservado </span>
                  {fmt(account, account.allocated)}
                </TableCell>
                <TableCell className={cn('py-3 pr-0', availableClass(account))}>
                  <span aria-hidden="true">Disponível </span>
                  {fmt(account, account.available)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  )
}
