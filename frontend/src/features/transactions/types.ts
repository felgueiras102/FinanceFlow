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
  /** Só nas pernas de transferências: a outra conta (destino na saída, origem na entrada). */
  counterpartAccountId?: string | null
}

export type Page<T> = { items: T[]; page: number; limit: number; total: number }

/** A lista de transações traz também o saldo de todas as páginas do filtro. */
export type TransactionPage<T> = Page<T> & {
  /** Entradas − saídas de todas as transações do filtro, com sinal ("-412.30"). */
  net: string
}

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

/**
 * Nas transações e nas recorrências o dinheiro que entra é "Receita" (Figma "Nova transação" e
 * "Receitas do mês"); nas categorias, "Rendimento" (Figma "Definições").
 */
export const ENTRY_KIND_LABEL = { EXPENSE: 'Despesa', INCOME: 'Receita' } as const
export const ENTRY_KIND_OPTIONS = (['EXPENSE', 'INCOME'] as const).map((value) => ({
  value,
  label: ENTRY_KIND_LABEL[value],
}))

export const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  INCOME: 'Receita',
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

/** A coluna "Estado" (Figma "Transações"): estorno, origem ou, nas restantes, "Confirmada". */
export function originLabel(t: Transaction) {
  if (t.status === 'REVERSED') return 'Estornada'
  if (t.reversalOfId) return 'Estorno'
  if (t.origin === 'RECURRING') return 'Recorrente'
  return t.origin === 'IMPORTED' ? 'Importada' : 'Confirmada'
}
