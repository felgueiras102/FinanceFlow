import { monthName, shortDate } from '@/lib/format'

export type Period = { from?: string; to?: string }
/** `named`: quando o período escolhido é este, o botão mostra o nome em vez das datas. */
export type PeriodPreset = Period & { label: string; named?: boolean }

/** O último dia do mês de uma data YYYY-MM-DD. */
function endOfMonth(date: string) {
  const [year, month] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
}

/** O mês inteiro de uma data YYYY-MM-DD: de 1 de dezembro a 31 de dezembro. */
export function monthPeriod(date: string) {
  const first = `${date.slice(0, 7)}-01`
  return { from: first, to: endOfMonth(first) }
}

export function periodPresets(today: string): PeriodPreset[] {
  const [year, month] = today.split('-').map(Number)
  const lastMonth = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10)
  return [
    { label: 'Este mês', ...monthPeriod(today) },
    { label: 'Mês passado', from: lastMonth, to: endOfMonth(lastMonth) },
    { label: 'Este ano', from: `${year}-01-01`, to: `${year}-12-31` },
    { label: 'Todo o período', from: undefined, to: undefined },
  ]
}

/** Os últimos `months` meses até hoje, inclusive: de 17 set a 17 dez. */
export function lastMonths(today: string, months: number): PeriodPreset {
  const [year, month, day] = today.split('-').map(Number)
  const from = new Date(Date.UTC(year, month - 1 - months, day)).toISOString().slice(0, 10)
  return { label: `Últimos ${months} meses`, from, to: today, named: true }
}

/** "01–31 mar 2026", "01 mar 2026 – 15 abr 2026", "Desde 01 mar 2026"… */
export function periodLabel({ from, to }: Period, locale: string) {
  if (from && to) {
    return from.slice(0, 7) === to.slice(0, 7)
      ? `${from.slice(8)}–${shortDate(to, locale, true)}`
      : `${shortDate(from, locale, true)} – ${shortDate(to, locale, true)}`
  }
  if (from) return `Desde ${shortDate(from, locale, true)}`
  if (to) return `Até ${shortDate(to, locale, true)}`
  return 'Todo o período'
}

/** "março", ou "março de 2025" fora do ano atual, se o período for um mês completo. */
export function fullMonthName({ from, to }: Period, locale: string, today: string) {
  if (!from?.endsWith('-01') || to !== endOfMonth(from)) return undefined
  const name = monthName(from, locale, 'long')
  return from.slice(0, 4) === today.slice(0, 4) ? name : `${name} de ${from.slice(0, 4)}`
}
