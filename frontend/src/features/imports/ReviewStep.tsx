import { DotBadge } from '@/components/DotBadge'
import { useMinWidth } from '@/hooks/use-min-width'
import { SignedAmount } from '@/components/SignedAmount'
import { EmptyState } from '@/components/states'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Notice } from '@/features/auth/Notice'
import { useCategories } from '@/features/categories/api'
import type { Category } from '@/features/categories/tree'
import { TABLE_FRAME, TABLE_HEAD_ROW } from '@/features/transactions/tableStyles'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { useRowAction, useRowCategory, type RowsParams } from './api'
import { isDuplicate, rawAmount, readAmount, rowMessage } from './messages'
import { RowCategory } from './RowCategory'
import {
  ROW_STATUSES,
  type ImportBatch,
  type ImportRow,
  type Mapping,
  type RowAction,
} from './types'

type Filter = 'ALL' | ImportRow['status']

const FILTERS: { value: Filter; label: string; empty: string }[] = [
  { value: 'ALL', label: 'Todas', empty: 'O ficheiro não tem linhas' },
  { value: 'VALID', label: 'Válidas', empty: 'Não há linhas válidas' },
  { value: 'INVALID', label: 'Com erro', empty: 'Não há linhas com erro' },
  { value: 'DUPLICATE', label: 'Duplicadas', empty: 'Não há linhas duplicadas' },
  { value: 'SKIPPED', label: 'Ignoradas', empty: 'Não há linhas ignoradas' },
]

const MOBILE_FILTERS: Filter[] = ['ALL', 'INVALID', 'DUPLICATE']

type Props = {
  batch: ImportBatch
  params: RowsParams
  onParamsChange: (params: RowsParams) => void
  /** Saídas e entradas aparecem na moeda da conta. */
  currency: string
  locale: string
  /** Mostra a página com as linhas a mudar (filtro ou página nova). */
  loading: boolean
  onBack: () => void
  onContinue: () => void
  /** Abre a confirmação de "Descartar importação". */
  onDiscard: () => void
}

const transactions = (n: number) => (n === 1 ? '1 transação' : `${n} transações`)

/**
 * Passo 3 (Figma "Linhas com erro" e a coluna "Categoria" da #89): separadores com contadores,
 * linhas com erro a vermelho e duplicadas a amarelo, sempre com o texto a dizer porquê.
 */
export function ReviewStep({
  batch,
  params,
  onParamsChange,
  currency,
  locale,
  loading,
  onBack,
  onContinue,
  onDiscard,
}: Props) {
  const isMobile = useIsMobile()
  const { summary, rows } = batch
  const filter: Filter = params.status ?? 'ALL'
  const count: Record<Filter, number> = {
    ALL: summary.total,
    VALID: summary.valid,
    INVALID: summary.invalid,
    DUPLICATE: summary.duplicate,
    SKIPPED: summary.skipped,
    IMPORTED: summary.imported,
  }
  // em telemóvel, os três filtros do Figma (e o que vier no endereço, como as válidas)
  const filters = isMobile
    ? FILTERS.filter((f) => MOBILE_FILTERS.includes(f.value) || f.value === filter)
    : FILTERS
  const pages = Math.max(1, Math.ceil(rows.total / rows.limit))

  const categories = useCategories(false)
  const action = useRowAction(batch.id)
  const category = useRowCategory(batch.id)
  const rowProps = {
    mapping: batch.mapping,
    categories: categories.data ?? [],
    currency,
    locale,
    pendingId: action.isPending
      ? action.variables?.rowId
      : category.isPending
        ? category.variables?.rowId
        : undefined,
    onAction: (row: ImportRow, a: RowAction) => action.mutate({ rowId: row.id, action: a }),
    onCategory: (row: ImportRow, categoryId: string | null) =>
      category.mutate({ rowId: row.id, categoryId }),
  }

  function content() {
    if (rows.items.length === 0) {
      return (
        <div className="rounded-xl bg-card px-4 ring-1 ring-foreground/10">
          <EmptyState title={FILTERS.find((f) => f.value === filter)?.empty ?? ''} />
        </div>
      )
    }
    return (
      <div className={cn('transition-opacity', loading && 'opacity-60')}>
        {isMobile ? (
          <ReviewList rows={rows.items} {...rowProps} />
        ) : (
          <ReviewTable rows={rows.items} {...rowProps} />
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Tabs
        value={filter}
        onValueChange={(value) => {
          const status = ROW_STATUSES.find((s) => s === value)
          onParamsChange({ page: 1, status })
        }}
        className="gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <TabsList
            aria-label="Resultado"
            // só desliza na horizontal, sem a barra vertical que o overflow-x sozinho criava
            className="h-9 w-full max-w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none] group-data-horizontal/tabs:h-9 md:w-fit [&::-webkit-scrollbar]:hidden"
          >
            {filters.map((f) => (
              <TabsTrigger
                key={f.value}
                value={f.value}
                className="px-3 text-[0.8125rem] data-active:bg-card data-active:font-semibold md:flex-none dark:data-active:bg-card"
              >
                {isMobile ? f.label : `${f.label} · ${count[f.value]}`}
              </TabsTrigger>
            ))}
          </TabsList>
          <p className="text-[0.8125rem] text-muted-foreground max-md:hidden">
            As linhas com erro não são importadas
          </p>
        </div>
        <p className="text-[0.8125rem] text-muted-foreground">
          Sugerimos a categoria que usaste da última vez. Podes mudá-la antes de importar.
        </p>
        <TabsContent value={filter}>{content()}</TabsContent>
      </Tabs>
      <Notice tone="info">
        Duplicada quer dizer que já tens, nesta conta, uma transação com a mesma data, o mesmo valor
        e a mesma descrição.
      </Notice>
      <WizardFooter
        page={rows.page}
        pages={pages}
        onPage={(page) => onParamsChange({ ...params, page })}
        valid={summary.valid}
        isMobile={isMobile}
        onBack={onBack}
        onContinue={onContinue}
        onDiscard={onDiscard}
      />
    </div>
  )
}

type FooterProps = {
  page: number
  pages: number
  onPage: (page: number) => void
  valid: number
  isMobile: boolean
  onBack: () => void
  onContinue: () => void
  onDiscard: () => void
}

function WizardFooter({
  page,
  pages,
  onPage,
  valid,
  isMobile,
  onBack,
  onContinue,
  onDiscard,
}: FooterProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {/* "Descartar" fica fora dos botões fixos em telemóvel: é a ação menos comum, e destrutiva */}
      <div className="flex flex-wrap items-center gap-3">
        <WizardPages page={page} pages={pages} onPage={onPage} />
        <Button variant="ghost" size="sm" className="text-destructive" onClick={onDiscard}>
          Descartar importação
        </Button>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-10 flex flex-col-reverse gap-2 border-t bg-background p-4 *:w-full md:static md:flex-row md:items-center md:border-0 md:bg-transparent md:p-0 md:*:w-auto">
        <Button variant="outline" onClick={onBack}>
          Voltar
        </Button>
        <Button onClick={onContinue} disabled={valid === 0}>
          {isMobile ? `Continuar com ${valid}` : `Continuar com ${transactions(valid)}`}
        </Button>
      </div>
    </div>
  )
}

function WizardPages({ page, pages, onPage }: Pick<FooterProps, 'page' | 'pages' | 'onPage'>) {
  return (
    <nav aria-label="Paginação" className="flex items-center gap-3">
      <p className="text-[0.8125rem] text-muted-foreground">
        Página {page} de {pages}
      </p>
      {pages > 1 && (
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Anterior
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
          >
            Seguinte
          </Button>
        </div>
      )}
    </nav>
  )
}

type RowProps = {
  mapping: Mapping | null
  categories: Category[]
  currency: string
  locale: string
  /** A linha com um pedido a decorrer: os botões dela ficam desativados. */
  pendingId?: string
  onAction: (row: ImportRow, action: RowAction) => void
  onCategory: (row: ImportRow, categoryId: string | null) => void
}

/** "2026-02-05" → "05/02/2026"; numa linha com erro, a data como vem no ficheiro. */
function dateText(row: ImportRow, mapping: Mapping | null) {
  if (row.date) {
    const [y, m, d] = row.date.split('-')
    return `${d}/${m}/${y}`
  }
  return mapping ? (row.raw[mapping.dateColumn] ?? '').trim() : ''
}

function Amount({ row, mapping, currency, locale }: { row: ImportRow } & RowProps) {
  const amount = row.amount ?? readAmount(row, mapping)
  if (amount === null) {
    return (
      <span className="font-mono text-xs text-erro-texto">{rawAmount(row, mapping) || '—'}</span>
    )
  }
  const inflow = !amount.startsWith('-')
  return (
    <SignedAmount
      amount={amount.replace(/^[-+]/, '')}
      currency={currency}
      locale={locale}
      inflow={inflow}
      struck={row.status === 'SKIPPED'}
    />
  )
}

function ResultBadge({ row }: { row: ImportRow }) {
  if (row.status === 'INVALID') return <DotBadge tone="danger">Com erro</DotBadge>
  if (row.status === 'SKIPPED') return <DotBadge tone="muted">Ignorada</DotBadge>
  if (row.status === 'IMPORTED') return <DotBadge tone="success">Importada</DotBadge>
  if (isDuplicate(row)) return <DotBadge tone="warning">Duplicada</DotBadge>
  return <DotBadge tone="success">Válida</DotBadge>
}

/** O que se pode fazer a cada linha; o nome de cada botão diz a linha ("Ignorar linha 6"). */
function RowActions({ row, pendingId, onAction }: { row: ImportRow } & RowProps) {
  const pending = pendingId === row.id
  const button = (action: RowAction, label: string, primary = false) => (
    <Button
      key={action}
      variant="ghost"
      size="sm"
      aria-label={`${label} linha ${row.rowNumber}`}
      disabled={pending}
      onClick={() => onAction(row, action)}
      className={cn('px-1.5', primary ? 'text-texto-destaque' : 'text-muted-foreground')}
    >
      {label}
    </Button>
  )

  switch (row.status) {
    case 'DUPLICATE':
      return [button('force', 'Importar mesmo assim', true), button('skip', 'Ignorar')]
    case 'SKIPPED':
      return button('force', 'Importar mesmo assim', true)
    case 'VALID':
      return row.forced ? (
        <>
          <DotBadge tone="success">Vai ser importada</DotBadge>
          {button('unforce', 'Desfazer')}
        </>
      ) : (
        button('skip', 'Ignorar')
      )
    default:
      return null
  }
}

const rowTone = (row: ImportRow) =>
  row.status === 'INVALID'
    ? 'bg-erro-fundo hover:bg-erro-fundo'
    : row.status !== 'SKIPPED' && isDuplicate(row)
      ? 'bg-aviso-fundo hover:bg-aviso-fundo'
      : row.status === 'SKIPPED' && 'text-muted-foreground'

function ReviewTable({ rows, ...props }: { rows: ImportRow[] } & RowProps) {
  // Below 1280 px the date and the result move under the description so the table fits.
  // They are rendered once, so screen readers do not read them twice.
  const wide = useMinWidth(1280)
  return (
    <div className={TABLE_FRAME}>
      <Table>
        <TableCaption className="sr-only">
          Linhas do ficheiro, com o resultado da validação e o que fazer a cada uma
        </TableCaption>
        <TableHeader className="bg-muted">
          <TableRow className={cn(TABLE_HEAD_ROW, '*:px-2 xl:*:px-3')}>
            <TableHead scope="col">Linha</TableHead>
            {wide && <TableHead scope="col">Data</TableHead>}
            <TableHead scope="col">Descrição</TableHead>
            <TableHead scope="col">Categoria</TableHead>
            {wide && <TableHead scope="col">Resultado</TableHead>}
            <TableHead scope="col" className="text-right">
              Montante
            </TableHead>
            <TableHead scope="col" className="min-w-36">
              O que fazer
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const message = rowMessage(row, props.mapping)
            const invalid = row.status === 'INVALID'
            return (
              <TableRow key={row.id} className={cn('*:px-2 *:py-2 xl:*:px-3', rowTone(row))}>
                <TableCell className="tabular-nums">{row.rowNumber}</TableCell>
                {wide && (
                  <TableCell className="font-mono text-xs">
                    {dateText(row, props.mapping)}
                  </TableCell>
                )}
                <TableCell className="min-w-40 whitespace-normal">
                  <span className="font-medium break-words">{row.description || '—'}</span>
                  {!wide && (
                    <>
                      <span className="block font-mono text-xs text-muted-foreground">
                        {dateText(row, props.mapping)}
                      </span>
                      <span className="mt-1 block">
                        <ResultBadge row={row} />
                      </span>
                    </>
                  )}
                  {!invalid && isDuplicate(row) && message && (
                    <span className="block text-xs text-aviso-texto">{message}</span>
                  )}
                </TableCell>
                <TableCell>
                  <RowCategory
                    row={row}
                    categories={props.categories}
                    disabled={props.pendingId === row.id}
                    onChange={(categoryId) => props.onCategory(row, categoryId)}
                  />
                </TableCell>
                {wide && (
                  <TableCell>
                    <ResultBadge row={row} />
                  </TableCell>
                )}
                <TableCell className="text-right">
                  <Amount row={row} {...props} />
                </TableCell>
                <TableCell className="whitespace-normal">
                  {invalid ? (
                    <span className="text-erro-texto">{message}</span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1">
                      <RowActions row={row} {...props} />
                    </div>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

/** Em telemóvel, cada linha é um cartão (Figma "Telemóvel · Rever"). */
function ReviewList({ rows, ...props }: { rows: ImportRow[] } & RowProps) {
  return (
    <ul aria-label="Linhas do ficheiro" className="space-y-3">
      {rows.map((row) => {
        const message = rowMessage(row, props.mapping)
        const invalid = row.status === 'INVALID'
        const duplicate = !invalid && row.status !== 'SKIPPED' && isDuplicate(row)
        return (
          <li
            key={row.id}
            className={cn(
              'space-y-2 rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10',
              invalid && 'ring-destructive',
              duplicate && 'ring-aviso',
              row.status === 'SKIPPED' && 'text-muted-foreground',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold wrap-anywhere">{row.description || '—'}</p>
              <Amount row={row} {...props} />
            </div>
            <p className="font-mono text-xs text-muted-foreground">
              {dateText(row, props.mapping)}
              <span className="font-sans"> · linha {row.rowNumber}</span>
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ResultBadge row={row} />
              {!invalid && (
                <div className="flex flex-wrap items-center gap-1">
                  <RowActions row={row} {...props} />
                </div>
              )}
            </div>
            {message && (invalid || duplicate) && (
              <p className={cn('text-xs', invalid ? 'text-erro-texto' : 'text-aviso-texto')}>
                {message}
              </p>
            )}
            {!invalid && row.amount !== null && (
              <RowCategory
                row={row}
                categories={props.categories}
                disabled={props.pendingId === row.id}
                onChange={(categoryId) => props.onCategory(row, categoryId)}
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}
