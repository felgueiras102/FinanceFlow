import { monthName } from '@/lib/format'

/** Um mês YYYY-MM válido; qualquer outra coisa escrita à mão no endereço é ignorada. */
export const isMonth = (value: string | null): value is string =>
  !!value && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value)

/** O mês `delta` meses antes (negativo) ou depois de `month`. */
export function shiftMonth(month: string, delta: number) {
  const [year, m] = month.split('-').map(Number)
  return new Date(Date.UTC(year, m - 1 + delta, 1)).toISOString().slice(0, 7)
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "Março 2026", para o botão do seletor. Com `withDe`: "Março de 2026". */
export function monthLabel(month: string, locale: string, withDe = false) {
  const name = capitalize(monthName(`${month}-01`, locale, 'long'))
  return `${name}${withDe ? ' de' : ''} ${month.slice(0, 4)}`
}

/** "19 dias até ao fim do mês", "Mês terminado" ou "Ainda não começou". `today` é YYYY-MM-DD. */
export function monthProgress(month: string, today: string) {
  const current = today.slice(0, 7)
  if (month < current) return 'Mês terminado'
  if (month > current) return 'Ainda não começou'
  const [year, m, day] = today.split('-').map(Number)
  const left = new Date(Date.UTC(year, m, 0)).getUTCDate() - day
  if (left === 0) return 'Último dia do mês'
  return `${left} ${left === 1 ? 'dia' : 'dias'} até ao fim do mês`
}
