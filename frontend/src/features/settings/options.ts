/** Os idiomas e formatos que a aplicação sabe mostrar. Os textos continuam em português. */
export const LOCALES = [
  { value: 'pt-PT', label: 'Português (Portugal)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'en-US', label: 'English (United States)' },
] as const

/** As moedas mais prováveis; a atual entra sempre, mesmo que não esteja aqui. */
const CURRENCIES = ['EUR', 'USD', 'GBP', 'BRL', 'CHF']

export const localeLabel = (locale: string) =>
  LOCALES.find((option) => option.value === locale)?.label ?? locale

/** A lista com `current` incluído (um valor antigo, ou um que o browser não conhece). */
const withCurrent = (list: readonly string[], current: string) =>
  list.includes(current) ? [...list] : [current, ...list]

export const currencies = (current: string) => withCurrent(CURRENCIES, current)

/** Todos os fusos do browser (cerca de 400), em ordem alfabética. */
export function timeZones(current: string): string[] {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  return withCurrent(all, current)
}
