import { ArrowRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { Account } from '@/features/accounts/types'
import { money, shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { TransferActions } from './TransferActions'
import { isEditable, type Transfer } from './types'

type ListProps = {
  transfers: Transfer[]
  accounts: Account[]
  locale: string
  /** YYYY-MM-DD: o ano só aparece nas datas de outros anos. */
  today: string
  /** Sem ações (ex.: o resumo na página de Contas). */
  readOnly?: boolean
}

/** Junta a cada transferência o que a lista mostra. */
function toRows({ transfers, accounts, locale, today, readOnly }: ListProps) {
  const nameOf = new Map(accounts.map((a) => [a.id, a.name]))
  return transfers.map((transfer) => {
    const from = nameOf.get(transfer.fromAccountId) ?? '—'
    const to = nameOf.get(transfer.toAccountId) ?? '—'
    return {
      transfer,
      from,
      to,
      label: `${from} → ${to}`,
      date: shortDate(transfer.date, locale, transfer.date.slice(0, 4) !== today.slice(0, 4)),
      reversed: transfer.status === 'REVERSED',
      // as listas não trazem os estornos: a original diz que foi estornada
      status: transfer.status === 'REVERSED' ? 'Estornada' : undefined,
      amount: money(transfer.amount, locale, transfer.currency),
      editable: !readOnly && isEditable(transfer),
    }
  })
}

type Row = ReturnType<typeof toRows>[number]

function Description({ transfer, reversed }: Row) {
  if (!transfer.description) return <span className="text-muted-foreground">Sem descrição</span>
  return (
    <span className={cn('wrap-anywhere', reversed && 'line-through')}>{transfer.description}</span>
  )
}

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="secondary" className="gap-1.5">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current opacity-60" />
      {status}
    </Badge>
  )
}

function Status({ status }: Row) {
  return status ? (
    <StatusBadge status={status} />
  ) : (
    <span className="text-muted-foreground">Confirmada</span>
  )
}

type TableProps = ListProps & {
  /**
   * Para uma coluna estreita (o resumo na página de Contas): a descrição só aparece em ecrãs muito
   * largos, o estado vai junto da conta de destino e as ações ficam sempre num menu.
   */
  compact?: boolean
}

export function TransfersTable({ compact = false, ...props }: TableProps) {
  const rows = toRows(props)
  // os nomes das contas podem partir linha numa coluna estreita
  const accountCell = cn('font-medium', compact && 'whitespace-normal wrap-anywhere')
  return (
    <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableHeader className="bg-muted">
          <TableRow className="hover:bg-transparent *:px-3 *:text-[0.6875rem] *:tracking-wider *:text-muted-foreground *:uppercase">
            <TableHead>Data</TableHead>
            <TableHead>De</TableHead>
            <TableHead>Para</TableHead>
            <TableHead className={cn(compact && 'hidden 2xl:table-cell')}>Descrição</TableHead>
            {!compact && <TableHead>Estado</TableHead>}
            <TableHead className="text-right">Montante</TableHead>
            {!props.readOnly && (
              <TableHead>
                <span className={cn('sr-only', !compact && 'xl:not-sr-only')}>Ações</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.transfer.id}
              className={cn('*:px-3 *:py-2.5', row.reversed && 'text-muted-foreground')}
            >
              <TableCell>{row.date}</TableCell>
              <TableCell className={accountCell}>{row.from}</TableCell>
              <TableCell className={accountCell}>
                {row.to}
                {compact && row.status && (
                  <span className="ml-1.5 inline-block align-middle">
                    <StatusBadge status={row.status} />
                  </span>
                )}
              </TableCell>
              <TableCell
                className={cn(
                  'whitespace-normal',
                  compact ? 'hidden min-w-32 2xl:table-cell' : 'min-w-40',
                )}
              >
                <Description {...row} />
              </TableCell>
              {!compact && (
                <TableCell>
                  <Status {...row} />
                </TableCell>
              )}
              <TableCell
                className={cn(
                  'text-right font-semibold whitespace-nowrap tabular-nums',
                  row.reversed && 'line-through',
                )}
              >
                {row.amount}
              </TableCell>
              {!props.readOnly && (
                <TableCell className="w-px">
                  {row.editable ? (
                    <>
                      {!compact && (
                        <div className="hidden xl:block">
                          <TransferActions
                            transfer={row.transfer}
                            label={row.label}
                            variant="text"
                          />
                        </div>
                      )}
                      <div className={cn(!compact && 'xl:hidden')}>
                        <TransferActions transfer={row.transfer} label={row.label} variant="menu" />
                      </div>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/** Em telemóvel e no resumo das Contas: cada transferência é um bloco de duas linhas. */
export function TransfersList(props: ListProps) {
  return (
    <ul className="divide-y rounded-xl bg-card px-4 ring-1 ring-foreground/10">
      {toRows(props).map((row) => (
        <li
          key={row.transfer.id}
          className={cn('flex items-center gap-3 py-3', row.reversed && 'text-muted-foreground')}
        >
          <div className="min-w-0 flex-1 text-sm">
            <p className="flex flex-wrap items-center gap-1.5 font-medium">
              {row.from}
              <ArrowRight aria-hidden="true" className="size-3.5" />
              <span className="sr-only">para</span>
              {row.to}
              {row.status && <StatusBadge status={row.status} />}
            </p>
            <p className="text-xs text-muted-foreground">
              {row.date} · <Description {...row} />
            </p>
          </div>
          <span
            className={cn(
              'text-sm font-semibold whitespace-nowrap tabular-nums',
              row.reversed && 'line-through',
            )}
          >
            {row.amount}
          </span>
          {!props.readOnly &&
            (row.editable ? (
              <TransferActions transfer={row.transfer} label={row.label} variant="menu" />
            ) : (
              <span className="size-7 shrink-0" />
            ))}
        </li>
      ))}
    </ul>
  )
}
