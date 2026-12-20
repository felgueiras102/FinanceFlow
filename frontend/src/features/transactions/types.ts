export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE', 'TRANSFER_IN', 'TRANSFER_OUT'] as const
export type TransactionType = (typeof TRANSACTION_TYPES)[number]

export type Transaction = {
  id: string
  type: TransactionType
  accountId: string
  categoryId: string | null
  amount: string // decimal em string, sempre positivo: a direção vem do tipo
  currency: string
  date: string // YYYY-MM-DD
  description: string
  status: 'CONFIRMED' | 'REVERSED'
  reversalOfId: string | null
  /** Só nas pernas: editam-se e estornam-se através da transferência. */
  transferId: string | null
  /** RECURRING: criada por uma regra de recorrência (#43). IMPORTED: veio de um CSV (#59). */
  origin?: 'MANUAL' | 'RECURRING' | 'IMPORTED'
}

export type Page<T> = { items: T[]; page: number; limit: number; total: number }

export type TransactionFilters = {
  page: number
  sort?: 'date' | 'amount'
  direction?: 'asc' | 'desc'
  accountId?: string
  categoryId?: string
  type?: TransactionType
  from?: string
  to?: string
  q?: string
}

export const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  INCOME: 'Rendimento',
  EXPENSE: 'Despesa',
  TRANSFER_IN: 'Transferência recebida',
  TRANSFER_OUT: 'Transferência enviada',
}

/** Uma perna de transferência. Uma importada sem categoria não é uma transferência. */
export const isTransferLeg = (t: Pick<Transaction, 'type' | 'transferId'>) =>
  t.transferId !== null || t.type === 'TRANSFER_IN' || t.type === 'TRANSFER_OUT'

export const isInflow = (type: TransactionType) => type === 'INCOME' || type === 'TRANSFER_IN'

/** As transferências gerem-se como um todo (#38) e um estorno não se edita nem se estorna. */
export const isEditable = (t: Transaction) =>
  (t.type === 'INCOME' || t.type === 'EXPENSE') && t.status === 'CONFIRMED' && !t.reversalOfId

export function originLabel(t: Transaction) {
  if (t.status === 'REVERSED') return 'Estornada'
  if (t.reversalOfId) return 'Estorno'
  if (t.origin === 'RECURRING') return 'Recorrente'
  return t.origin === 'IMPORTED' ? 'Importada' : 'Manual'
}
