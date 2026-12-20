import { bcp47, shortDate } from '@/lib/format'
import type { Session } from './api'

/**
 * A API só guarda um resumo do user agent ("Chrome em Windows", "Outro em Linux", "curl"):
 * aqui fica como no Figma, "Chrome · Windows".
 */
export function deviceName(userAgent: string): string {
  const [browser, system] = userAgent.split(' em ')
  if (browser === 'Outro') return system ? `Outro browser · ${system}` : 'Dispositivo desconhecido'
  return system ? `${browser} · ${system}` : browser
}

/** Telemóvel ou tablet, para o ícone. */
export const isMobile = (userAgent: string) => /em (Android|iOS)$/.test(userAgent)

/** O dia (AAAA-MM-DD) de um instante, no fuso indicado. */
function dayIn(instant: Date, timeZone?: string) {
  return instant.toLocaleDateString('sv-SE', { timeZone })
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/**
 * "hoje às 09:12", "ontem às 18:40", "há 3 dias" ou "12 mar" (mais de uma semana).
 * Os dias contam-se no fuso do perfil, não no do browser.
 */
export function whenText(iso: string, locale: string, timeZone?: string, now = new Date()): string {
  const instant = new Date(iso)
  const days = daysBetween(dayIn(instant, timeZone), dayIn(now, timeZone))
  const time = new Intl.DateTimeFormat(bcp47(locale), {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(instant)
  if (days <= 0) return `hoje às ${time}`
  if (days === 1) return `ontem às ${time}`
  if (days < 7) return `há ${days} dias`
  const day = dayIn(instant, timeZone)
  return shortDate(day, locale, day.slice(0, 4) !== dayIn(now, timeZone).slice(0, 4))
}

/** A atual primeiro; depois as mais recentes. */
export const sortSessions = (sessions: Session[]) =>
  [...sessions].sort(
    (a, b) => Number(b.current) - Number(a.current) || b.lastSeenAt.localeCompare(a.lastSeenAt),
  )
