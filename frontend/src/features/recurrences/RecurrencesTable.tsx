import { DotBadge } from '@/components/DotBadge'
import { SignedAmount } from '@/components/SignedAmount'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { monthName, shortDate } from '@/lib/format'
import { describeRule } from './describeRule'
import { RuleActions } from './RuleActions'
import type { RecurrenceRule } from './types'

type Props = {
  rules: RecurrenceRule[]
  locale: string
  /** YYYY-MM-DD: o ano só aparece nas datas de outros anos. */
  today: string
  onEdit: (rule: RecurrenceRule, opener: HTMLButtonElement) => void
}

/** "Termina em jun" aparece quando o fim está a menos de 60 dias. */
const ENDING_SOON_DAYS = 60

const daysBetween = (from: string, to: string) =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000

function StatusBadge({
  rule,
  locale,
  today,
}: { rule: RecurrenceRule } & Pick<Props, 'locale' | 'today'>) {
  if (rule.status === 'PAUSED') return <DotBadge tone="muted">Pausada</DotBadge>
  if (rule.status === 'ENDED') return <DotBadge tone="outline">Terminada</DotBadge>
  if (rule.endDate && daysBetween(today, rule.endDate) <= ENDING_SOON_DAYS) {
    return <DotBadge tone="warning">Termina em {monthName(rule.endDate, locale)}</DotBadge>
  }
  return <DotBadge tone="success">Ativa</DotBadge>
}

/** Só as ativas têm uma próxima data: uma pausada recomeça a partir do dia em que for retomada. */
function nextDate(rule: RecurrenceRule, locale: string, today: string) {
  if (rule.status !== 'ACTIVE' || !rule.nextOccurrenceDate) return '—'
  const d = rule.nextOccurrenceDate
  return shortDate(d, locale, d.slice(0, 4) !== today.slice(0, 4))
}

function Amount({ rule, locale }: { rule: RecurrenceRule; locale: string }) {
  return (
    <SignedAmount
      amount={rule.amount}
      currency={rule.currency}
      locale={locale}
      inflow={rule.type === 'INCOME'}
    />
  )
}

export function RecurrencesTable({ rules, locale, today, onEdit }: Props) {
  return (
    <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableHeader className="bg-muted">
          <TableRow className="hover:bg-transparent *:px-3 *:text-[0.6875rem] *:tracking-wider *:text-muted-foreground *:uppercase">
            <TableHead>Descrição</TableHead>
            <TableHead className="hidden xl:table-cell">Conta</TableHead>
            <TableHead>Frequência</TableHead>
            <TableHead>Próxima</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="text-right">Montante</TableHead>
            <TableHead>Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rules.map((rule) => (
            <TableRow key={rule.id} className="*:px-3 *:py-3">
              <TableCell className="min-w-40 whitespace-normal">
                <span className="font-medium wrap-anywhere">
                  {rule.description || 'Sem descrição'}
                </span>
                <span className="block text-xs text-muted-foreground">{rule.categoryName}</span>
              </TableCell>
              <TableCell className="hidden xl:table-cell">{rule.accountName}</TableCell>
              <TableCell>{describeRule(rule)}</TableCell>
              <TableCell className="tabular-nums">{nextDate(rule, locale, today)}</TableCell>
              <TableCell>
                <StatusBadge rule={rule} locale={locale} today={today} />
              </TableCell>
              <TableCell className="text-right">
                <Amount rule={rule} locale={locale} />
              </TableCell>
              <TableCell className="w-px">
                <RuleActions rule={rule} variant="text" onEdit={(opener) => onEdit(rule, opener)} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/** Em telemóvel, cada regra é um bloco de duas linhas em vez de uma linha da tabela. */
export function RecurrencesList({ rules, locale, today, onEdit }: Props) {
  return (
    <ul className="divide-y rounded-xl bg-card px-4 ring-1 ring-foreground/10">
      {rules.map((rule) => (
        <li key={rule.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1 space-y-1 text-sm">
            <p className="font-medium wrap-anywhere">{rule.description || 'Sem descrição'}</p>
            <p className="text-xs text-muted-foreground">
              {describeRule(rule)}
              {rule.status === 'ACTIVE' && ` · próxima ${nextDate(rule, locale, today)}`}
            </p>
            {rule.status !== 'ACTIVE' && <StatusBadge rule={rule} locale={locale} today={today} />}
          </div>
          <div className="text-sm">
            <Amount rule={rule} locale={locale} />
          </div>
          {rule.status === 'ENDED' ? (
            <span className="size-7 shrink-0" />
          ) : (
            <RuleActions rule={rule} variant="menu" onEdit={(opener) => onEdit(rule, opener)} />
          )}
        </li>
      ))}
    </ul>
  )
}
