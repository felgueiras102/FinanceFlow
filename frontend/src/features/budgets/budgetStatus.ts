export type BudgetLevel = 'ok' | 'warning' | 'over'
export type BudgetStatus = { level: BudgetLevel; label: string; indicatorClassName: string }

/** A partir desta percentagem, a barra passa a amarelo. */
export const WARNING_PERCENT = 80

/**
 * O estado de um orçamento, com a cor da barra e um texto, para não depender só da cor.
 * Usa o `percent` da API. `remaining` negativo conta como excedido mesmo quando a percentagem
 * arredondada fica nos 100 (ex.: 300,50 € de 300 €).
 */
export function budgetStatus(percent: number, remaining?: string): BudgetStatus {
  if (percent > 100 || Number(remaining) < 0) {
    return { level: 'over', label: 'Excedido', indicatorClassName: 'bg-destructive' }
  }
  if (percent >= WARNING_PERCENT) {
    return { level: 'warning', label: 'Perto do limite', indicatorClassName: 'bg-aviso' }
  }
  return { level: 'ok', label: 'Dentro do orçamento', indicatorClassName: 'bg-chart-1' }
}
