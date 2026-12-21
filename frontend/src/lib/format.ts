/** O perfil aceita "pt_PT", que o Intl rejeita. */
export const bcp47 = (locale: string) => locale.replace('_', '-')

// Criar um Intl.NumberFormat é caro e as tabelas formatam centenas de valores: um por opções.
const numberFormats = new Map<string, Intl.NumberFormat>()

function numberFormat(locale: string, options: Intl.NumberFormatOptions) {
  const key = `${locale}|${JSON.stringify(options)}`
  let format = numberFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(bcp47(locale), options)
    numberFormats.set(key, format)
  }
  return format
}

/**
 * O sinal dos negativos como no Figma e no SignedAmount: "− 412,80 €" (U+2212 e um espaço que não
 * parte a linha), e não o "-412,80 €" do Intl. Um valor que arredonda para zero fica sem sinal.
 */
function withSign(n: number, format: (abs: number) => string) {
  const text = format(Math.abs(n))
  return n < 0 && /[1-9]/.test(text) ? `\u2212\u00a0${text}` : text
}

/** Só para mostrar: os valores que vão para a API continuam strings. */
export function money(value: string | number, locale: string, currency: string) {
  const format = numberFormat(locale, {
    style: 'currency',
    currency,
    // o pt-PT só separa os milhares a partir de 10 000
    useGrouping: 'always',
  })
  return withSign(Number(value), (abs) => format.format(abs))
}

/** Como money(), mas sem cêntimos quando o valor é inteiro ("168 €", "16,50 €"). Para listas compactas. */
export function moneyCompact(value: string | number, locale: string, currency: string) {
  const n = Number(value)
  const format = numberFormat(locale, {
    style: 'currency',
    currency,
    useGrouping: 'always',
    ...(Number.isInteger(n) && { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  })
  return withSign(n, (abs) => format.format(abs))
}

/** "38,6": sempre `digits` casas decimais. */
export const decimal = (value: number, locale: string, digits = 1) =>
  numberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(
    value,
  )

/** "€" para EUR: o símbolo da moeda no locale do utilizador, para o sufixo dos campos. */
export const currencySymbol = (currency: string, locale: string) =>
  numberFormat(locale, { style: 'currency', currency })
    .formatToParts(0)
    .find((part) => part.type === 'currency')?.value ?? currency

/** "," em pt-PT, "." em en-GB. */
export const decimalSeparator = (locale: string) =>
  numberFormat(locale, {})
    .formatToParts(1.1)
    .find((part) => part.type === 'decimal')?.value ?? '.'

/** "12,50" em pt-PT, "12.50" em en-GB: o exemplo nas mensagens de erro dos campos de valor. */
export const amountExample = (value: number, locale: string) =>
  numberFormat(locale, { minimumFractionDigits: 2, useGrouping: false }).format(value)

/**
 * Um valor da API como se escreve no campo: "1500.0000" fica "1500,00" em pt-PT. A API guarda 4
 * casas; só se tiram zeros, nunca se arredonda.
 */
export function amountInput(value: string, locale: string) {
  const [integer, fraction = ''] = value.split('.')
  return `${integer}${decimalSeparator(locale)}${fraction.replace(/0+$/, '').padEnd(2, '0')}`
}

/** Os mesmos 15 dígitos antes da vírgula que a API aceita. */
const MAX_INTEGER_DIGITS = 15

/**
 * O que se escreveu num campo de valor, pronto para a API ("1234.56"); null se não é um valor.
 *
 * Em pt-PT: "1234,56", "1.234,56", "1 234,56" e, sem vírgula, "1234.56" (teclados com ponto).
 * "1.234" é ambíguo (mil ou um vírgula dois?) e é rejeitado: melhor um erro do que gravar o
 * valor errado. Em en-GB: "1234.56" e "1,234.56"; "12,50" é rejeitado em vez de virar 1250.
 */
export function parseAmount(input: string, locale: string): string | null {
  const text = input
    .trim()
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/\s*€\s*/g, '')
  const signed = /^([-−]?)\s*(.+)$/.exec(text)
  if (!signed) return null
  const [, sign, body] = signed

  const dec = decimalSeparator(locale)
  const group = dec === ',' ? '.' : ','
  const esc = (char: string) => `\\${char}`
  // milhares com o separador do locale ou com espaços, sempre o mesmo e de 3 em 3 dígitos
  let match = new RegExp(
    `^(\\d{1,3}(?:([${esc(group)} ])\\d{3})(?:\\2\\d{3})*|\\d+)(?:${esc(dec)}(\\d{1,2}))?$`,
  ).exec(body)
  if (match && match[2] === '.' && match[3] === undefined) return null
  // com vírgula decimal, o ponto também serve de decimal quando não há vírgula
  match ??= dec === ',' ? /^(\d+)()(?:\.(\d{1,2}))?$/.exec(body) : null
  if (!match) return null

  const integer = match[1].replace(/\D/g, '')
  if (integer.length > MAX_INTEGER_DIGITS) return null
  return `${sign ? '-' : ''}${integer}${match[3] ? `.${match[3]}` : ''}`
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

/** "7 de março" em pt-PT, "7 March" em en-GB. Sem passar pelo fuso do browser. */
export const dayMonth = (date: string, locale: string) =>
  new Intl.DateTimeFormat(bcp47(locale), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${date.slice(0, 10)}T00:00:00Z`),
  )

/** "12/04/2026" em pt-PT e en-GB, "04/12/2026" em en-US. Sem passar pelo fuso do browser. */
export const numericDate = (date: string, locale: string) =>
  new Intl.DateTimeFormat(bcp47(locale), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date.slice(0, 10)}T00:00:00Z`))

/** "EUR · Euro (€)": o código, o nome e o símbolo da moeda. */
export function currencyLabel(code: string, locale: string) {
  const name = new Intl.DisplayNames(bcp47(locale), { type: 'currency' }).of(code) ?? code
  return `${code} · ${name[0].toUpperCase()}${name.slice(1)} (${currencySymbol(code, locale)})`
}

/** "2026-03-01" + (−1) → "2026-02-28". Em UTC, para não depender do fuso do browser. */
export function addDays(date: string, days: number) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}
