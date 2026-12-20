import { monthName } from '@/lib/format'

/** "dezembro de 2026". */
export const deadlineLabel = (date: string, locale: string) =>
  `${monthName(date, locale, 'long')} de ${date.slice(0, 4)}`

/** "2 objetivos". */
export const goalCount = (n: number) => `${n} ${n === 1 ? 'objetivo' : 'objetivos'}`
