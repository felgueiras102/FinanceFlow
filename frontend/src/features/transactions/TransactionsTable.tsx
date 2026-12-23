import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink } from 'lucide-react'
import { Link } from 'react-router'
import { DotBadge } from '@/components/DotBadge'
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
import type { Category } from '@/features/categories/tree'
import { shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { TABLE_FRAME, TABLE_HEAD_ROW } from './tableStyles'
import { TransactionActions } from './TransactionActions'
import {
  TransactionAmount,
  TransactionCategory,
  TransactionCategoryIcon,
  TransactionDescription,
} from './TransactionCells'
import {
  isEditable,
  isTransferLeg,
  originLabel,
  type Transaction,
  type TransactionFilters,
} from './types'

type ListProps = {
  transactions: Transaction[]
  accounts: Account[]
  categories: Category[]
  /** Em vez do formulário de edição, enquanto faltam as contas ou as categorias. */
  formFallback?: ReactNode
  locale: string
  /** YYYY-MM-DD: o ano só aparece nas datas de outros anos. */
  today: string
}

/** Junta a cada transação o que a lista mostra. */
function toRows({ transactions, accounts, categories, formFallback, locale, today }: ListProps) {
  const accountById = new Map(accounts.map((a) => [a.id, a]))
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  return transactions.map((transaction) => ({
    transaction,
    category: transaction.categoryId ? categoryById.get(transaction.categoryId) : undefined,
    isTransfer: isTransferLeg(transaction),
    uncategorized: transaction.categoryId === null && !isTransferLeg(transaction),
    accountName: accountLabel(transaction, accountById),
    date: shortDate(transaction.date, locale, transaction.date.slice(0, 4) !== today.slice(0, 4)),
    origin: originLabel(transaction),
    reversed: transaction.status === 'REVERSED',
    actions: isEditable(transaction)
      ? { transaction, accounts, categories, formFallback }
      : undefined,
  }))
}

/**
 * O nome da conta; numa transferência, as duas contas pela ordem do dinheiro ("Conta à ordem →
 * Poupança"), como no Figma "Transações".
 */
function accountLabel(transaction: Transaction, accountById: Map<string, Account>) {
  const name = (id: string) => accountById.get(id)?.name ?? '—'
  const own = name(transaction.accountId)
  if (!transaction.counterpartAccountId) return own
  const other = name(transaction.counterpartAccountId)
  return transaction.type === 'TRANSFER_IN' ? `${other} → ${own}` : `${own} → ${other}`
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

const Description = ({ transaction, reversed }: Row) => (
  <TransactionDescription description={transaction.description} reversed={reversed} withNote />
)

const Amount = ({ row: { transaction, reversed }, locale }: { row: Row; locale: string }) => (
  <TransactionAmount {...transaction} reversed={reversed} locale={locale} />
)

/** "Confirmada" em texto simples; o resto (recorrente, importada, estorno) numa etiqueta. */
function Origin({ origin }: Row) {
  if (origin === 'Confirmada') return <span className="text-muted-foreground">{origin}</span>
  if (origin === 'Recorrente') return <DotBadge tone="info">{origin}</DotBadge>
  if (origin === 'Importada') return <DotBadge tone="outline">{origin}</DotBadge>
  return <Badge variant="secondary">{origin}</Badge>
}

type TableProps = ListProps & {
  filters: TransactionFilters
  update: (patch: Partial<TransactionFilters>) => void
}

export function TransactionsTable({ filters, update, ...list }: TableProps) {
  const rows = toRows(list)
  const sorting = { filters, update }
  return (
    <div className={TABLE_FRAME}>
      <Table>
        <TableHeader className="bg-muted">
          <TableRow className={TABLE_HEAD_ROW}>
            <SortableHead {...sorting} sort="date" label="Data" />
            <TableHead>Descrição</TableHead>
            <TableHead>Categoria</TableHead>
            <TableHead className="hidden xl:table-cell">Conta</TableHead>
            <TableHead className="hidden xl:table-cell">Estado</TableHead>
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
                {/* sem a coluna do estado, é aqui que se vê que é um estorno */}
                {row.origin !== 'Confirmada' && (
                  <span className="block text-xs text-muted-foreground xl:hidden">
                    {row.origin}
                  </span>
                )}
              </TableCell>
              <TableCell>
                <TransactionCategory {...row} />
              </TableCell>
              <TableCell className="hidden xl:table-cell">{row.accountName}</TableCell>
              <TableCell className="hidden xl:table-cell">
                <Origin {...row} />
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
                  <>
                    <div className="hidden xl:block">
                      <TransferLink />
                    </div>
                    {/* em tablet, só o ícone, como o menu das outras ações: o texto não cabe */}
                    <div className="xl:hidden">
                      <TransferLink compact />
                    </div>
                  </>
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
          <TransactionCategoryIcon {...row} />
          <div className="min-w-0 flex-1 text-sm">
            <Description {...row} />
            <p className="text-xs text-muted-foreground">
              {row.date} · {row.origin === 'Confirmada' ? row.accountName : row.origin}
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
