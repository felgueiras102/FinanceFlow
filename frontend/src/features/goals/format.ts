import { monthName } from '@/lib/format'

/** "dezembro de 2026". */
export const deadlineLabel = (date: string, locale: string) =>
  `${monthName(date, locale, 'long')} de ${date.slice(0, 4)}`

/** "€" para EUR: o símbolo da moeda no locale do utilizador, para o sufixo dos campos. */
export function currencySymbol(currency: string, locale: string) {
  return (
    new Intl.NumberFormat(locale.replace('_', '-'), { style: 'currency', currency })
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value ?? currency
  )
}

/** "2 objetivos". */
export const goalCount = (n: number) => `${n} ${n === 1 ? 'objetivo' : 'objetivos'}`
