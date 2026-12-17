export type TransferStatus = 'CONFIRMED' | 'REVERSED'

export type TransferLeg = {
  id: string
  accountId: string
  type: 'TRANSFER_OUT' | 'TRANSFER_IN'
  status: TransferStatus
}

export type Transfer = {
  id: string
  fromAccountId: string
  toAccountId: string
  amount: string // decimal em string, sempre positivo
  currency: string
  date: string // YYYY-MM-DD
  description: string
  status: TransferStatus
  /** Preenchido na transferência inversa criada por um estorno. */
  reversalOfId: string | null
  legs: TransferLeg[]
}

/** Uma estornada e uma inversa já não mudam (a API responde 422). */
export const isEditable = (t: Transfer) => t.status === 'CONFIRMED' && !t.reversalOfId

/** Para somar montantes sem os erros das casas decimais do JavaScript. */
export const toCents = (amount: string) => Math.round(Number(amount) * 100)
export const fromCents = (cents: number) => cents / 100
