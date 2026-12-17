import { ArrowDown, ArrowLeftRight, ArrowUp, ArrowUpDown, ExternalLink } from 'lucide-react'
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
import type { Account } from '@/features/accounts/types'
import { CategoryIcon } from '@/features/categories/CategoryIcon'
import type { Category } from '@/features/categories/tree'
import { money, shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { TransactionActions } from './TransactionActions'
import {
  isEditable,
  isInflow,
  originLabel,
  type Transaction,
  type TransactionFilters,
} from './types'

type ListProps = {
  transactions: Transaction[]
  accounts: Account[]
  categories: Category[]
  locale: string
  /** YYYY-MM-DD: o ano só aparece nas datas de outros anos. */
  today: string
}

/** Junta a cada transação o que a lista mostra. */
function toRows({ transactions, accounts, categories, locale, today }: ListProps) {
  const accountById = new Map(accounts.map((a) => [a.id, a]))
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  return transactions.map((transaction) => ({
    transaction,
    category: transaction.categoryId ? categoryById.get(transaction.categoryId) : undefined,
    isTransfer: transaction.categoryId === null,
    accountName: accountById.get(transaction.accountId)?.name ?? '—',
    date: shortDate(transaction.date, locale, transaction.date.slice(0, 4) !== today.slice(0, 4)),
    origin: originLabel(transaction),
    reversed: transaction.status === 'REVERSED',
    actions: isEditable(transaction) ? { transaction, accounts, categories } : undefined,
  }))
}

type Row = ReturnType<typeof toRows>[number]

/** As pernas editam-se e estornam-se na página das transferências. */
function TransferLink({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      to="/transfers"
      aria-label={compact ? 'Ver transferência' : undefined}
      className="inline-flex items-center gap-1 text-sm font-medium whitespace-nowrap text-texto-destaque hover:underline"
    >
      {compact ? <ExternalLink aria-hidden="true" className="size-4" /> : 'Ver transferência'}
    </Link>
  )
}

function Icon({ category, isTransfer }: Row) {
  if (category) return <CategoryIcon category={category} />
  if (!isTransfer) return null // as categorias ainda estão a carregar
  return (
    <span className="shrink-0 rounded-md bg-muted p-1.5">
      <ArrowLeftRight aria-hidden="true" className="size-4" />
    </span>
  )
}

function Description({ transaction, reversed }: Row) {
  if (!transaction.description) return <span className="text-muted-foreground">Sem descrição</span>
  return (
    <span className={cn('font-medium wrap-anywhere', reversed && 'line-through')}>
      {transaction.description}
    </span>
  )
}

/** Com cor e sinal: só a cor não chega para quem não a distingue. */
function Amount({ row: { transaction, reversed }, locale }: { row: Row; locale: string }) {
  const inflow = isInflow(transaction.type)
  return (
    <span
      className={cn(
        'font-semibold whitespace-nowrap tabular-nums',
        reversed && 'line-through',
        !reversed && (inflow ? 'text-sucesso-texto' : 'text-erro-texto'),
      )}
    >
      {inflow ? '+' : '−'}
      {money(transaction.amount, locale, transaction.currency)}
    </span>
  )
}

type TableProps = ListProps & {
  filters: TransactionFilters
  update: (patch: Partial<TransactionFilters>) => void
}

export function TransactionsTable({ filters, update, ...list }: TableProps) {
  const rows = toRows(list)
  const sorting = { filters, update }
  return (
    <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableHeader className="bg-muted">
          <TableRow className="hover:bg-transparent *:px-3 *:text-[0.6875rem] *:tracking-wider *:text-muted-foreground *:uppercase">
            <SortableHead {...sorting} sort="date" label="Data" />
            <TableHead>Descrição</TableHead>
            <TableHead>Categoria</TableHead>
            <TableHead className="hidden xl:table-cell">Conta</TableHead>
            <TableHead className="hidden xl:table-cell">Origem</TableHead>
            <SortableHead {...sorting} sort="amount" label="Montante" className="text-right" />
            <TableHead>
              <span className="sr-only xl:not-sr-only">Ações</span>
            </TableHead>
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
                {/* sem a coluna da origem, é aqui que se vê que é um estorno */}
                {row.origin !== 'Manual' && (
                  <span className="block text-xs text-muted-foreground xl:hidden">
                    {row.origin}
                  </span>
                )}
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2.5">
                  <Icon {...row} />
                  {row.isTransfer ? 'Transferência' : row.category?.name}
                </div>
              </TableCell>
              <TableCell className="hidden xl:table-cell">{row.accountName}</TableCell>
              <TableCell className="hidden xl:table-cell">
                {row.origin === 'Manual' ? (
                  <span className="text-muted-foreground">{row.origin}</span>
                ) : (
                  <Badge variant="secondary">{row.origin}</Badge>
                )}
              </TableCell>
              <TableCell className="text-right">
                <Amount row={row} locale={list.locale} />
              </TableCell>
              <TableCell className="w-px">
                {row.actions ? (
                  <>
                    <div className="hidden xl:block">
                      <TransactionActions {...row.actions} variant="text" />
                    </div>
                    <div className="xl:hidden">
                      <TransactionActions {...row.actions} variant="menu" />
                    </div>
                  </>
                ) : row.transaction.transferId ? (
                  <TransferLink />
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

type SortableHeadProps = Pick<TableProps, 'filters' | 'update'> & {
  sort: NonNullable<TransactionFilters['sort']>
  label: string
  className?: string
}

function SortableHead({ sort, label, className, filters, update }: SortableHeadProps) {
  // sem nada no endereço, a API ordena pela data, da mais recente para a mais antiga
  const current = (filters.sort ?? 'date') === sort ? (filters.direction ?? 'desc') : undefined
  const Arrow = current ? (current === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
  return (
    <TableHead
      className={className}
      aria-sort={current ? (current === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-sm uppercase outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        onClick={() => update({ sort, direction: current === 'desc' ? 'asc' : 'desc' })}
      >
        {label}
        <Arrow aria-hidden="true" className={cn('size-3', !current && 'opacity-40')} />
      </button>
    </TableHead>
  )
}

/** Em telemóvel, cada transação é um bloco de duas linhas em vez de uma linha da tabela. */
export function TransactionsList(props: ListProps) {
  return (
    <ul className="divide-y rounded-xl bg-card px-4 ring-1 ring-foreground/10">
      {toRows(props).map((row) => (
        <li
          key={row.transaction.id}
          className={cn('flex items-center gap-3 py-3', row.reversed && 'text-muted-foreground')}
        >
          <Icon {...row} />
          <div className="min-w-0 flex-1 text-sm">
            <Description {...row} />
            <p className="text-xs text-muted-foreground">
              {row.date} · {row.origin === 'Manual' ? row.accountName : row.origin}
            </p>
          </div>
          <div className="text-sm">
            <Amount row={row} locale={props.locale} />
          </div>
          {row.actions ? (
            <TransactionActions {...row.actions} variant="menu" />
          ) : row.transaction.transferId ? (
            <TransferLink compact />
          ) : (
            <span className="size-7 shrink-0" />
          )}
        </li>
      ))}
    </ul>
  )
}
