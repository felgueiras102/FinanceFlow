export const FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const
export type Frequency = (typeof FREQUENCIES)[number]
export type RecurrenceStatus = 'ACTIVE' | 'PAUSED' | 'ENDED'

/** Igual à resposta de GET /recurrence-rules. */
export type RecurrenceRule = {
  id: string
  accountId: string
  accountName: string
  categoryId: string
  categoryName: string
  type: 'INCOME' | 'EXPENSE'
  amount: string // decimal em string, sempre positivo: a direção vem do tipo
  currency: string
  description: string
  frequency: Frequency
  intervalCount: number
  dayOfMonth: number | null
  startDate: string // YYYY-MM-DD
  endDate: string | null
  /** null quando a regra terminou. */
  nextOccurrenceDate: string | null
  status: RecurrenceStatus
}

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  DAILY: 'Diária',
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensal',
  YEARLY: 'Anual',
}

/** Só as regras mensais e anuais escolhem o dia do mês (a API rejeita-o nas outras). */
export const usesDayOfMonth = (frequency: Frequency) =>
  frequency === 'MONTHLY' || frequency === 'YEARLY'

const UNIT: Record<Frequency, [one: string, many: string]> = {
  DAILY: ['dia', 'dias'],
  WEEKLY: ['semana', 'semanas'],
  MONTHLY: ['mês', 'meses'],
  YEARLY: ['ano', 'anos'],
}

/** "mês" ou "meses", para o campo "Repetir a cada". */
export const intervalUnit = (frequency: Frequency, count: number) =>
  UNIT[frequency][count === 1 ? 0 : 1]
