import { shortDate } from '@/lib/format'

const bcp47 = (locale: string) => locale.replace('_', '-')

/** "3 KB", "1,2 MB". */
export function fileSize(bytes: number, locale: string) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  const mb = new Intl.NumberFormat(bcp47(locale), { maximumFractionDigits: 1 }).format(
    bytes / (1024 * 1024),
  )
  return `${mb} MB`
}

/** "hoje, 10:14", "ontem, 21:05", "2 mar, 18:20" ou "2 mar 2025, 18:20", no fuso do utilizador. */
export function uploadedAt(
  iso: string,
  locale: string,
  timeZone: string | undefined,
  today: string,
) {
  const at = new Date(iso)
  const day = at.toLocaleDateString('sv-SE', { timeZone })
  const time = at.toLocaleTimeString(bcp47(locale), {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  })
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10)
  if (day === today) return `hoje, ${time}`
  if (day === yesterday) return `ontem, ${time}`
  return `${shortDate(day, locale, day.slice(0, 4) !== today.slice(0, 4))}, ${time}`
}

const longDate = (date: string, locale: string, parts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(bcp47(locale), { ...parts, timeZone: 'UTC' }).format(new Date(date))

/**
 * "entre 1 e 12 de março de 2026", "entre 28 de fevereiro e 3 de março de 2026",
 * "entre 30 de dezembro de 2025 e 2 de janeiro de 2026" ou "a 1 de março de 2026".
 */
export function dateRangePhrase(first: string, last: string, locale: string) {
  const full = { day: 'numeric', month: 'long', year: 'numeric' } as const
  if (first === last) return `a ${longDate(first, locale, full)}`
  const end = longDate(last, locale, full)
  if (first.slice(0, 7) === last.slice(0, 7)) {
    return `entre ${Number(first.slice(8, 10))} e ${end}`
  }
  if (first.slice(0, 4) === last.slice(0, 4)) {
    return `entre ${longDate(first, locale, { day: 'numeric', month: 'long' })} e ${end}`
  }
  return `entre ${longDate(first, locale, full)} e ${end}`
}
