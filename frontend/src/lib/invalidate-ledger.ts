import type { QueryClient } from '@tanstack/react-query'

/** Tudo o que depende de movimentos. Usa-se sempre que se cria, edita, estorna ou importa. */
const LEDGER_KEYS = ['accounts', 'transactions', 'transfers', 'budgets', 'dashboard', 'reports']

export const invalidateLedger = (qc: QueryClient) =>
  Promise.all(LEDGER_KEYS.map((key) => qc.invalidateQueries({ queryKey: [key] })))
