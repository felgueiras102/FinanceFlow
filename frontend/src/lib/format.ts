/** O perfil aceita "pt_PT", que o Intl rejeita. */
const bcp47 = (locale: string) => locale.replace('_', '-')

/** Só para mostrar: os valores que vão para a API continuam strings. */
export function money(value: string | number, locale: string, currency: string) {
  return new Intl.NumberFormat(bcp47(locale), {
    style: 'currency',
    currency,
    // o pt-PT só separa os milhares a partir de 10 000
    useGrouping: 'always',
  }).format(Number(value))
}

/** Como money(), mas sem cêntimos quando o valor é inteiro ("168 €", "16,50 €"). Para listas compactas. */
export function moneyCompact(value: string | number, locale: string, currency: string) {
  const n = Number(value)
  return new Intl.NumberFormat(bcp47(locale), {
    style: 'currency',
    currency,
    useGrouping: 'always',
    ...(Number.isInteger(n) && { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  }).format(n)
}

/** YYYY-MM-DD no fuso do utilizador. */
export const today = (timeZone?: string) => new Date().toLocaleDateString('sv-SE', { timeZone })

/** "mar". Formata uma data YYYY-MM-DD sem a deslocar para o fuso do browser. */
export const monthName = (date: string, locale: string, month: 'short' | 'long' = 'short') =>
  new Intl.DateTimeFormat(bcp47(locale), { month, timeZone: 'UTC' })
    .format(new Date(date))
    .replace('.', '')

/** "12 mar" ou, com o ano, "12 mar 2026". O formato curto do pt-PT seria "12/03". */
export function shortDate(date: string, locale: string, withYear = false) {
  const [year, , day] = date.split('-')
  return `${day} ${monthName(date, locale)}${withYear ? ` ${year}` : ''}`
}

/** "EUR · Euro (€)": o código, o nome e o símbolo da moeda. */
export function currencyLabel(code: string, locale: string) {
  const tag = bcp47(locale)
  const name = new Intl.DisplayNames(tag, { type: 'currency' }).of(code) ?? code
  const symbol =
    new Intl.NumberFormat(tag, { style: 'currency', currency: code })
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value ?? code
  return `${code} · ${name[0].toUpperCase()}${name.slice(1)} (${symbol})`
}
