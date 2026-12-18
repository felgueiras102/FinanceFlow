/** Os nomes seguem a resposta da API (GET /budgets?month=YYYY-MM). */
export type Budget = {
  id: string
  categoryId: string
  categoryName: string
  month: string // "2026-12"
  limit: string // "300.00"
  currency: string
  spent: string
  remaining: string // pode ser negativo
  percent: number // inteiro; pode passar de 100
}
