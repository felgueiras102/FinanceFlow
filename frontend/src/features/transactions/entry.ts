import { KIND_OPTIONS } from '@/features/categories/tree'
import type { TransactionValues } from './schema'

/** O que se pode registar no diálogo "Nova transação". */
export type EntryType = TransactionValues['type'] | 'TRANSFER'

export const ENTRY_OPTIONS: readonly { value: EntryType; label: string }[] = [
  ...KIND_OPTIONS,
  { value: 'TRANSFER', label: 'Transferência' },
]
