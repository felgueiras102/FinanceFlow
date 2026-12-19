export type GoalStatus = 'ACTIVE' | 'ACHIEVED' | 'CANCELLED'

/** Os nomes seguem a resposta da API (GET /savings-goals, SavingsGoalOutput da #47). */
export type SavingsGoal = {
  id: string
  name: string
  targetAmount: string // "3000.00"
  currency: string
  targetDate: string | null // YYYY-MM-DD
  status: GoalStatus
  contributed: string
  /** Nunca negativo: um objetivo ultrapassado fica a zero. */
  remaining: string
  /** Inteiro, arredondado para baixo. Pode passar de 100. */
  progressPercent: number
}

/** POST /savings-goals. Sem prazo, o campo não vai. */
export type CreateGoalBody = { name: string; targetAmount: string; targetDate?: string }

/** PATCH /savings-goals/{id}. Um campo ausente não muda; `targetDate: null` tira o prazo. */
export type GoalChanges = { name?: string; targetAmount?: string; targetDate?: string | null }

/** POST /savings-goals/{id}/contributions. */
export type ContributionBody = { accountId: string; amount: string; date: string; note?: string }
