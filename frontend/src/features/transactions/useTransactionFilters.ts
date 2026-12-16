import { useSearchParams } from 'react-router'
import { TRANSACTION_TYPES, type TransactionFilters } from './types'

/** Uma data válida YYYY-MM-DD; qualquer outra coisa escrita à mão no endereço é ignorada. */
const date = (value: string | null) =>
  value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined

const oneOf = <T extends string>(options: readonly T[], value: string | null) =>
  options.find((option) => option === value)

/** Os filtros vivem no endereço: recarregar a página ou partilhar o link mantém-nos. */
export function useTransactionFilters() {
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page'))
  const filters: TransactionFilters = {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    sort: oneOf(['date', 'amount'], params.get('sort')),
    direction: oneOf(['asc', 'desc'], params.get('direction')),
    accountId: params.get('accountId') || undefined,
    categoryId: params.get('categoryId') || undefined,
    type: oneOf(TRANSACTION_TYPES, params.get('type')),
    from: date(params.get('from')),
    to: date(params.get('to')),
    q: params.get('q') || undefined,
  }

  /** Qualquer alteração volta à página 1, exceto quando é a própria página que muda. */
  const update = (patch: Partial<TransactionFilters>, options?: { replace: boolean }) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('page')
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === '' || (key === 'page' && value === 1)) next.delete(key)
        else next.set(key, String(value))
      }
      return next
    }, options)

  return { filters, update, clear: () => setParams({}) }
}
