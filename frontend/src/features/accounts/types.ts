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
  /** Todas as transações da conta, estornos e pernas de transferências incluídos. */
  transactionCount: number
  /** ISO 8601. null se não está arquivada, ou se foi arquivada antes de a data ser guardada. */
  archivedAt: string | null
  /** Só nos cartões, e opcional. Os três vêm a null quando não há limite. */
  creditLimit: string | null
  /** O que se deve: o saldo negativo, ou zero se o cartão foi pago a mais. */
  creditUsed: string | null
  /** Limite − usado. Negativo quando o limite foi ultrapassado. */
  creditAvailable: string | null
  /** Reservado para objetivos ativos e atingidos (#48). */
  allocated: string
  /** Saldo − reservado. Pode ser negativo. */
  available: string
  /** true quando o reservado passa do saldo. É só um aviso. */
  warning: boolean
  /** O banco ou o emissor do cartão ("CGD", "Visa"). Opcional. */
  institution: string | null
  /** Só nas contas à ordem e de poupança, sem espaços. Opcional. */
  iban: string | null
  /** Só nos cartões: os 4 últimos dígitos. Opcional. */
  cardLastDigits: string | null
  /** YYYY-MM-DD do movimento mais recente; null sem movimentos. */
  lastTransactionDate: string | null
}

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  CHECKING: 'À ordem',
  SAVINGS: 'Poupança',
  CASH: 'Dinheiro',
  CREDIT_CARD: 'Cartão de crédito',
}
