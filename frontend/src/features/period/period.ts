import { periodLabel } from '@/features/transactions/period'
import { monthName, today as todayIn } from '@/lib/format'

/** Um intervalo de datas YYYY-MM-DD, os dois dias incluídos. */
export type Period = { from: string; to: string }
export type Unit = 'month' | 'quarter' | 'year'

const MONTHS: Record<Unit, number> = { month: 1, quarter: 3, year: 12 }

const ymd = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)

/** [ano, mês] de uma data YYYY-MM-DD, com o mês a começar em 0, como no JavaScript. */
const parts = (iso: string): [number, number] => [
  Number(iso.slice(0, 4)),
  Number(iso.slice(5, 7)) - 1,
]

/** O mês, trimestre ou ano civil que contém o mês. `month` começa em 0, como no JavaScript. */
export function periodOf(unit: Unit, year: number, month: number): Period {
  const size = MONTHS[unit]
  const start = month - (((month % size) + size) % size)
  return { from: ymd(year, start, 1), to: ymd(year, start + size, 0) }
}

/** O mês, trimestre ou ano de hoje. `today` é YYYY-MM-DD (por omissão, no fuso do browser). */
export function currentPeriod(unit: Unit = 'month', today: string = todayIn()): Period {
  return periodOf(unit, ...parts(today))
}

/** Anda `delta` meses, trimestres ou anos para trás (negativo) ou para a frente. */
export function shiftPeriod(unit: Unit, period: Period, delta: number): Period {
  const [year, month] = parts(period.from)
  const size = MONTHS[unit]
  return { from: ymd(year, month + delta * size, 1), to: ymd(year, month + (delta + 1) * size, 0) }
}

/** Qual dos três botões está ativo; `null` se as datas foram escritas à mão no endereço. */
export function unitOf(period: Period): Unit | null {
  const units: Unit[] = ['month', 'quarter', 'year']
  return (
    units.find((unit) => {
      const p = periodOf(unit, ...parts(period.from))
      return p.from === period.from && p.to === period.to
    }) ?? null
  )
}

/** Os últimos `n` meses completos, a acabar no mês em que o período termina. */
export function lastMonthsOf(n: number, period: Period): Period {
  const [year, month] = parts(period.to)
  return { from: ymd(year, month - n + 1, 1), to: ymd(year, month + 1, 0) }
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "1.º trimestre" */
const quarterName = (period: Period) => `${Math.floor(parts(period.from)[1] / 3) + 1}.º trimestre`

/** "Março 2026", "1.º trimestre 2026" ou "2026"; com datas à mão, "1–15 mar 2026". */
export function periodTitle(period: Period, locale: string) {
  const year = period.from.slice(0, 4)
  switch (unitOf(period)) {
    case 'month':
      return `${capitalize(monthName(period.from, locale, 'long'))} ${year}`
    case 'quarter':
      return `${quarterName(period)} ${year}`
    case 'year':
      return year
    default:
      return periodLabel(period, locale)
  }
}

/** "março de 2026", "1.º trimestre de 2026" ou "2026", para usar numa frase. */
export function periodPhrase(period: Period, locale: string) {
  const year = period.from.slice(0, 4)
  switch (unitOf(period)) {
    case 'month':
      return `${monthName(period.from, locale, 'long')} de ${year}`
    case 'quarter':
      return `${quarterName(period)} de ${year}`
    case 'year':
      return year
    default:
      return periodLabel(period, locale)
  }
}

/**
 * Os `n` meses que acabam em `end`, para usar numa frase: "últimos 12 meses" se acabam no mês atual,
 * senão "12 meses até março de 2026". Um só mês é dito pelo nome: "março de 2026".
 */
export function trailingMonths(n: number, end: string, today: string, locale: string) {
  const month = `${monthName(end, locale, 'long')} de ${end.slice(0, 4)}`
  if (n === 1) return month
  return end.slice(0, 7) === today.slice(0, 7) ? `últimos ${n} meses` : `${n} meses até ${month}`
}

/** "mês", "trimestre", "ano" ou "período", como em "Receitas do mês". */
export function unitNoun(unit: Unit | null) {
  return unit ? { month: 'mês', quarter: 'trimestre', year: 'ano' }[unit] : 'período'
}

/**
 * O período anterior, para "vs. fevereiro": o mês ("fevereiro"), o trimestre ("4.º trimestre")
 * ou o ano ("2025"). O ano só aparece quando muda. Com datas à mão: "período anterior".
 */
export function previousPeriodName(period: Period, locale: string) {
  const unit = unitOf(period)
  if (!unit) return 'período anterior'
  const previous = shiftPeriod(unit, period, -1)
  const year = previous.from.slice(0, 4)
  if (unit === 'year') return year
  const name = unit === 'month' ? monthName(previous.from, locale, 'long') : quarterName(previous)
  return year === period.from.slice(0, 4) ? name : `${name} de ${year}`
}
