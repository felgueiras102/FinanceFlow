import type { TransactionValues } from './schema'
import { ENTRY_KIND_OPTIONS } from './types'

/** O que se pode registar no diálogo "Nova transação". */
export type EntryType = TransactionValues['type'] | 'TRANSFER'

export const ENTRY_OPTIONS: readonly { value: EntryType; label: string }[] = [
  ...ENTRY_KIND_OPTIONS,
  { value: 'TRANSFER', label: 'Transferência' },
]
