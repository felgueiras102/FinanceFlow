import { TableSkeleton } from '@/components/states'
import { SignedAmount } from '@/components/SignedAmount'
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
import { monthLabel } from '@/features/budgets/month'
import { savingsRate } from '@/features/dashboard/kpis'
import type { Cashflow } from '@/features/dashboard/types'
import { TABLE_FRAME, TABLE_HEAD_ROW } from '@/features/transactions/tableStyles'
import { money } from '@/lib/format'
import { cn } from '@/lib/utils'
import { percentText } from './format'

type Props = {
  cashflow?: Cashflow
  isError: boolean
  onRetry: () => void
  /** "janeiro a março de 2026", para a legenda. */
  phrase: string
  locale: string
}

type AmountProps = {
  value: string
  currency: string
  locale: string
  /** Entrada (+) ou saída (−); sem ele, o sentido vem do sinal do valor (o saldo). */
  inflow?: boolean
}

/** Montante com sinal: "+" a verde, "−" a vermelho. Zero (um mês sem movimentos) fica sem cor. */
function Amount({ value, currency, locale, inflow }: AmountProps) {
  const n = Number(value)
  if (n === 0) {
    return (
      <span className="whitespace-nowrap text-muted-foreground tabular-nums">
        {money(0, locale, currency)}
      </span>
    )
  }
  return (
    <SignedAmount
      amount={value.replace('-', '')}
      currency={currency}
      locale={locale}
      inflow={inflow ?? n > 0}
    />
  )
}

/** A tabela por mês do período (Figma): receitas, despesas, saldo do mês e poupança. */
export function MonthlyTable({ cashflow, isError, onRetry, phrase, locale }: Props) {
  function content() {
    if (!cashflow) {
      return isError ? (
        <div role="alert" className={cn(TABLE_FRAME, 'space-y-3 px-4 py-6 text-sm')}>
          <p>Não foi possível carregar os valores por mês.</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Tentar de novo
          </Button>
        </div>
      ) : (
        <TableSkeleton rows={3} />
      )
    }
    const { currency } = cashflow
    return (
      <div className={TABLE_FRAME}>
        <Table>
          <TableCaption className="sr-only">
            Receitas, despesas, saldo e poupança de cada mês de {phrase}
          </TableCaption>
          <TableHeader className="bg-muted">
            <TableRow className={cn(TABLE_HEAD_ROW, '*:px-4')}>
              <TableHead scope="col">Mês</TableHead>
              <TableHead scope="col" className="text-right">
                Receitas
              </TableHead>
              <TableHead scope="col" className="text-right">
                Despesas
              </TableHead>
              <TableHead scope="col" className="text-right">
                Saldo do mês
              </TableHead>
              <TableHead scope="col" className="text-right">
                Poupança
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cashflow.items.map((item) => {
              const rate = savingsRate(item.income, item.net)
              return (
                <TableRow key={item.period} className="*:px-4 *:py-2.5 hover:bg-transparent">
                  <TableHead scope="row" className="h-auto font-normal text-foreground">
                    {monthLabel(item.period.slice(0, 7), locale)}
                  </TableHead>
                  <TableCell className="text-right">
                    <Amount value={item.income} currency={currency} locale={locale} inflow />
                  </TableCell>
                  <TableCell className="text-right">
                    <Amount
                      value={item.expense}
                      currency={currency}
                      locale={locale}
                      inflow={false}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Amount value={item.net} currency={currency} locale={locale} />
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {/* sem receitas não há taxa */}
                    {rate === null ? '—' : percentText(rate, locale)}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    )
  }

  return (
    <section aria-labelledby="reports-by-month" className="space-y-2">
      <h2 id="reports-by-month" className="sr-only">
        Por mês
      </h2>
      {content()}
    </section>
  )
}
