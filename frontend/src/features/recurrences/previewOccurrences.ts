import type { Frequency } from './types'

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`

type Shape = {
  frequency: Frequency
  intervalCount: number
  dayOfMonth?: number | null
  startDate: string
  endDate?: string | null
}

/** Para não ficar preso numa regra diária que começou há muitos anos. */
const MAX_STEPS = 50_000

/**
 * As próximas datas de uma regra, iguais às do backend (OccurrenceCalculator, #42): cada ocorrência
 * conta-se a partir do início (nunca da anterior), um dia que o mês não tem passa a ser o último e a
 * primeira é no próprio início ou depois. O fim conta.
 *
 * Com `from`, salta as datas anteriores (ex.: hoje, para uma regra que já está a correr).
 */
export function previewOccurrences(r: Shape, count = 3, from?: string): string[] {
  // as datas tratam-se em UTC: em hora local, a meia-noite podia recuar um dia
  const start = new Date(`${r.startDate}T00:00:00Z`)
  const at = (monthsToAdd: number) => {
    // partir do dia 1 evita o transbordo (31 jan + 1 mês = 3 mar)
    const first = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + monthsToAdd, 1))
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
    const day = Math.min(r.dayOfMonth ?? start.getUTCDate(), last)
    return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), day))
  }
  const nth = (n: number): string => {
    if (r.frequency === 'DAILY' || r.frequency === 'WEEKLY') {
      const days = n * r.intervalCount * (r.frequency === 'WEEKLY' ? 7 : 1)
      return iso(new Date(start.getTime() + days * 86_400_000))
    }
    const unit = r.frequency === 'YEARLY' ? 12 : 1
    // o dia pedido já passou no mês de início: começa no mês (ou ano) seguinte
    const shift = at(0) < start ? unit : 0
    return iso(at(shift + n * unit * r.intervalCount))
  }

  const out: string[] = []
  for (let n = 0; out.length < count && n < MAX_STEPS; n++) {
    const d = nth(n)
    if (r.endDate && d > r.endDate) break
    if (!from || d >= from) out.push(d)
  }
  return out
}
