import { Fragment } from 'react'
import { SegmentedRadio } from '@/components/SegmentedRadio'
import { TableSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { TABLE_FRAME, TABLE_HEAD_ROW } from '@/features/transactions/tableStyles'
import { money } from '@/lib/format'
import { cn } from '@/lib/utils'
import { percentText } from './format'
import type { CategoryReport, CategoryReportType } from './types'

const TYPES = [
  { value: 'EXPENSE', label: 'Despesas' },
  { value: 'INCOME', label: 'Receitas' },
] as const satisfies readonly { value: CategoryReportType; label: string }[]

const NOUN: Record<CategoryReportType, string> = { EXPENSE: 'despesas', INCOME: 'receitas' }

type Props = {
  type: CategoryReportType
  onTypeChange: (type: CategoryReportType) => void
  report?: CategoryReport
  isError: boolean
  onRetry: () => void
  /** "janeiro a março de 2026", para a legenda. */
  phrase: string
  locale: string
}

/**
 * O detalhe por categoria (não está no Figma; é uma tarefa da #53): uma linha por categoria-mãe e,
 * por baixo, as subcategorias. Também é a alternativa textual de "Despesas por categoria".
 */
export function CategoryDetail({
  type,
  onTypeChange,
  report,
  isError,
  onRetry,
  phrase,
  locale,
}: Props) {
  function content() {
    if (!report) {
      return isError ? (
        <div role="alert" className={cn(TABLE_FRAME, 'space-y-3 px-4 py-6 text-sm')}>
          <p>Não foi possível carregar as categorias.</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Tentar de novo
          </Button>
        </div>
      ) : (
        <TableSkeleton rows={4} />
      )
    }
    if (report.items.length === 0) {
      return (
        <p className={cn(TABLE_FRAME, 'px-4 py-8 text-center text-sm text-muted-foreground')}>
          Sem {NOUN[type]} neste período.
        </p>
      )
    }
    const fmt = (value: string) => money(value, locale, report.currency)
    const pct = (value: string) => percentText(Number(value), locale)
    return (
      <div className={TABLE_FRAME}>
        <Table>
          <TableCaption className="sr-only">
            {type === 'EXPENSE' ? 'Despesas' : 'Receitas'} por categoria em {phrase}, com as
            subcategorias
          </TableCaption>
          <TableHeader className="bg-muted">
            <TableRow className={cn(TABLE_HEAD_ROW, '*:px-4')}>
              <TableHead scope="col">Categoria</TableHead>
              <TableHead scope="col" className="text-right">
                Total
              </TableHead>
              <TableHead scope="col" className="text-right">
                % do total
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.items.map((item) => (
              <Fragment key={item.categoryId}>
                <TableRow className="*:px-4 *:py-2.5 hover:bg-transparent">
                  <TableHead scope="row" className="h-auto font-medium text-foreground">
                    {item.name}
                  </TableHead>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {fmt(item.total)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{pct(item.percent)}</TableCell>
                </TableRow>
                {item.children.map((child) => (
                  <TableRow
                    key={child.categoryId}
                    className="text-muted-foreground *:px-4 *:py-2 hover:bg-transparent"
                  >
                    <TableHead
                      scope="row"
                      className="h-auto pl-10 font-normal text-muted-foreground"
                    >
                      <span aria-hidden="true" className="mr-1.5">
                        ↳
                      </span>
                      {child.name}
                    </TableHead>
                    <TableCell className="text-right tabular-nums">{fmt(child.total)}</TableCell>
                    <TableCell className="text-right tabular-nums">{pct(child.percent)}</TableCell>
                  </TableRow>
                ))}
              </Fragment>
            ))}
          </TableBody>
          <TableFooter className="bg-muted/50">
            <TableRow className="*:px-4 *:py-2.5 hover:bg-transparent">
              <TableHead scope="row" className="h-auto text-foreground">
                Total
              </TableHead>
              <TableCell className="text-right font-semibold tabular-nums">
                {fmt(report.total)}
              </TableCell>
              <TableCell className="text-right tabular-nums">{percentText(100, locale)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
    )
  }

  return (
    <section aria-labelledby="reports-by-category" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="reports-by-category" className="font-heading text-lg font-semibold">
          Detalhe por categoria
        </h2>
        <SegmentedRadio
          label="Tipo de movimento"
          size="sm"
          options={TYPES}
          value={type}
          onValueChange={onTypeChange}
        />
      </div>
      {content()}
    </section>
  )
}
