import { monthName, shortDate } from '@/lib/format'

export type Period = { from?: string; to?: string }

/** O último dia do mês de uma data YYYY-MM-DD. */
function endOfMonth(date: string) {
  const [year, month] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
}

export function periodPresets(today: string) {
  const [year, month] = today.split('-').map(Number)
  const thisMonth = `${today.slice(0, 7)}-01`
  const lastMonth = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10)
  return [
    { label: 'Este mês', from: thisMonth, to: endOfMonth(thisMonth) },
    { label: 'Mês passado', from: lastMonth, to: endOfMonth(lastMonth) },
    { label: 'Este ano', from: `${year}-01-01`, to: `${year}-12-31` },
    { label: 'Todo o período', from: undefined, to: undefined },
  ]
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
