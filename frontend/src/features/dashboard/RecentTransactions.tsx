import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { TABLE_FRAME, TABLE_HEAD_ROW } from '@/features/transactions/tableStyles'
import {
  TransactionAmount,
  TransactionCategory,
  TransactionCategoryIcon,
  TransactionDescription,
} from '@/features/transactions/TransactionCells'
import { useIsMobile } from '@/hooks/use-mobile'
import { shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { RecentTransaction } from './types'

type Props = {
  transactions: RecentTransaction[]
  locale: string
  /** YYYY-MM-DD: o ano só aparece nas datas de outros anos. */
  today: string
  /** "Ver todas" leva o período para as Transações. */
  allHref: string
}

/** O painel é um resumo: a API manda 10, mas o resto está nas Transações. */
const SHOWN = 3

function toRows({ transactions, locale, today }: Props) {
  return transactions.slice(0, SHOWN).map((t) => ({
    transaction: t,
    // uma importada pode não ter categoria: só as pernas de transferência são "Transferência"
    isTransfer: t.type === 'TRANSFER_IN' || t.type === 'TRANSFER_OUT',
    uncategorized: t.categoryId === null && t.type !== 'TRANSFER_IN' && t.type !== 'TRANSFER_OUT',
    category: t.categoryName
      ? {
          name: t.categoryName,
          kind: t.type === 'INCOME' ? ('INCOME' as const) : ('EXPENSE' as const),
        }
      : undefined,
    reversed: t.status === 'REVERSED',
    date: shortDate(t.date, locale, t.date.slice(0, 4) !== today.slice(0, 4)),
  }))
}

type Row = ReturnType<typeof toRows>[number]

function Description({ transaction, reversed }: Row) {
  return (
    <>
      <TransactionDescription description={transaction.description} reversed={reversed} />
      {reversed && (
        <Badge variant="secondary" className="ml-2 align-middle">
          Estornada
        </Badge>
      )}
    </>
  )
}

/** As últimas 3 transações (de qualquer período), só para ver: sem ordenação nem ações. */
export function RecentTransactions(props: Props) {
  const isMobile = useIsMobile()
  const rows = toRows(props)
  const { locale } = props

  function content() {
    if (rows.length === 0) {
      return (
        <p className={cn(TABLE_FRAME, 'px-4 py-8 text-center text-sm text-muted-foreground')}>
          Ainda não tens transações.
        </p>
      )
    }
    if (isMobile) {
      return (
        <ul className="divide-y">
          {rows.map((row) => (
            <li
              key={row.transaction.id}
              className={cn(
                'flex items-center gap-3 py-3',
                row.reversed && 'text-muted-foreground',
              )}
            >
              <TransactionCategoryIcon {...row} />
              <div className="min-w-0 flex-1 text-sm">
                <Description {...row} />
                <p className="text-xs text-muted-foreground">
                  {row.category?.name ?? (row.isTransfer ? 'Transferência' : 'Sem categoria')} ·{' '}
                  {row.date}
                </p>
              </div>
              <div className="text-sm">
                <TransactionAmount {...row.transaction} reversed={row.reversed} locale={locale} />
              </div>
            </li>
          ))}
        </ul>
      )
    }
    return (
      <div className={TABLE_FRAME}>
        <Table>
          <TableHeader className="bg-muted">
            <TableRow className={TABLE_HEAD_ROW}>
              <TableHead>Data</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead className="hidden lg:table-cell">Conta</TableHead>
              <TableHead className="text-right">Montante</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.transaction.id}
                className={cn('*:px-3 *:py-2.5', row.reversed && 'text-muted-foreground')}
              >
                <TableCell>{row.date}</TableCell>
                <TableCell className="min-w-40 whitespace-normal">
                  <Description {...row} />
                </TableCell>
                <TableCell>
                  <TransactionCategory {...row} />
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  {row.transaction.accountName}
                </TableCell>
                <TableCell className="text-right">
                  <TransactionAmount {...row.transaction} reversed={row.reversed} locale={locale} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    )
  }

  return (
    <section
      aria-labelledby="recent-transactions"
      // em telemóvel, o título e a lista ficam num só cartão
      className={
        isMobile ? 'rounded-xl bg-card px-4 pt-4 pb-1 ring-1 ring-foreground/10' : 'space-y-2'
      }
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2
          id="recent-transactions"
          className={isMobile ? 'font-heading text-lg font-semibold' : 'sr-only'}
        >
          Últimas transações
        </h2>
        <Link
          to={props.allHref}
          aria-label="Ver todas as transações"
          className="ml-auto text-sm font-medium text-texto-destaque hover:underline"
        >
          Ver todas
        </Link>
      </div>
      {content()}
    </section>
  )
}
