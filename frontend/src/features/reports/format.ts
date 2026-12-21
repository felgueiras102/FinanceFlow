import { periodTitle, type Period } from '@/features/period/period'
import { decimal, monthName } from '@/lib/format'
import type { CategoryReport } from './types'

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** O último dia do mês de uma data YYYY-MM-DD. */
const endOfMonth = (iso: string) =>
  new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 0)).toISOString().slice(0, 10)

/**
 * O período numa frase: "março de 2026", "janeiro a março de 2026" ou
 * "novembro de 2025 a fevereiro de 2026". Com datas escritas à mão, "05–20 jan 2026".
 */
export function rangePhrase({ from, to }: Period, locale: string) {
  if (!from.endsWith('-01') || to !== endOfMonth(to)) return periodTitle({ from, to }, locale)
  const [fromYear, toYear] = [from.slice(0, 4), to.slice(0, 4)]
  const [first, last] = [monthName(from, locale, 'long'), monthName(to, locale, 'long')]
  if (from.slice(0, 7) === to.slice(0, 7)) return `${first} de ${toYear}`
  if (fromYear === toYear) return `${first} a ${last} de ${toYear}`
  return `${first} de ${fromYear} a ${last} de ${toYear}`
}

/** "38,6 %" (ou "25 %", com `digits = 0`). */
export const percentText = (value: number, locale: string, digits = 1) =>
  `${decimal(value, locale, digits)} %`

export type ShareRow = {
  key: string
  name: string
  total: string
  /** Do total geral, em %. */
  percent: number
  /** A linha "Outras (N)", que junta as restantes. */
  others: boolean
}

/**
 * As `shown` maiores categorias e "Outras (N)" com as restantes (Figma). Se só sobrar uma,
 * aparece ela própria: "Outras (1)" não diria nada.
 */
export function topShares({ items, total }: CategoryReport, shown = 5): ShareRow[] {
  const rows = (list: CategoryReport['items']) =>
    list.map((item) => ({
      key: item.categoryId,
      name: item.name,
      total: item.total,
      percent: Number(item.percent),
      others: false,
    }))
  if (items.length <= shown + 1) return rows(items)

  const rest = items.slice(shown)
  // em cêntimos, para a soma não ganhar casas decimais a mais
  const cents = rest.reduce((sum, item) => sum + Math.round(Number(item.total) * 100), 0)
  const grand = Number(total)
  return [
    ...rows(items.slice(0, shown)),
    {
      key: 'others',
      name: `Outras (${rest.length})`,
      total: (cents / 100).toFixed(2),
      percent: grand > 0 ? cents / grand : 0,
      others: true,
    },
  ]
}

/**
 * O último dia de cada mês de `from` a `to` (ou hoje, no mês corrente). Os meses que ainda não
 * começaram ficam de fora: o saldo deles seria só o de hoje.
 */
export function monthEnds({ from, to }: { from: string; to: string }, today: string): string[] {
  const ends: string[] = []
  const [year, month] = from.split('-').map(Number)
  for (let i = 0; ; i++) {
    const first = new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 10)
    if (first > to || first > today) break
    const last = new Date(Date.UTC(year, month + i, 0)).toISOString().slice(0, 10)
    ends.push(last < today ? last : today)
  }
  return ends
}
