const DAY = 86_400_000

/**
 * Dias de calendário entre hoje e uma data "YYYY-MM-DD" (negativo se já passou).
 *
 * `today` pode ser uma data "YYYY-MM-DD" (o dia de hoje no fuso do utilizador) ou um Date, do qual
 * conta o dia local. As duas datas passam a meia-noite UTC antes de se subtrair: misturar a
 * meia-noite UTC com a hora local (`new Date(iso) - Date.now()`) falha por um dia, e uma mudança
 * de hora pelo meio daria 23 ou 25 horas.
 */
export function daysUntil(isoDate: string, today: Date | string = new Date()): number {
  const todayUtc =
    typeof today === 'string'
      ? Date.parse(`${today}T00:00:00Z`)
      : Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((Date.parse(`${isoDate}T00:00:00Z`) - todayUtc) / DAY)
}
