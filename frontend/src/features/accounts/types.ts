export const ACCOUNT_TYPES = ['CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD'] as const
export type AccountType = (typeof ACCOUNT_TYPES)[number]

export type Account = {
  id: string
  name: string
  type: AccountType
  openingBalance: string // decimal em string, nunca number
  openingDate: string // YYYY-MM-DD
  currency: string
  archived: boolean
  /** Calculado pela API: abertura + entradas − saídas. Pode ser negativo. */
  balance: string
}

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  CHECKING: 'À ordem',
  SAVINGS: 'Poupança',
  CASH: 'Dinheiro',
  CREDIT_CARD: 'Cartão de crédito',
}
