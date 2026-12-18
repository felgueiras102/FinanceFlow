/**
 * A regra mensal que continua uma transação: começa no mês seguinte, para o gerador não voltar a
 * criar a deste mês, e guarda o dia original (31 volta a ser 31 em março, depois dos 28 de fevereiro).
 *
 * '2026-01-31' → { startDate: '2026-02-28', dayOfMonth: 31 }
 */
export function monthlyFrom(date: string): { startDate: string; dayOfMonth: number } {
  const [y, m, d] = date.split('-').map(Number)
  // os meses do Date começam em 0: `m` (1 a 12) já é o mês seguinte
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  const next = new Date(Date.UTC(y, m, Math.min(d, lastDay)))
  return { startDate: next.toISOString().slice(0, 10), dayOfMonth: d }
}

/** "12/04/2026", sem passar pelo fuso do browser. */
export const numericDate = (date: string) => date.split('-').reverse().join('/')
