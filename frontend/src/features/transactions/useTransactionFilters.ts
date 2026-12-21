import { useSearchParams } from 'react-router'
import { monthPeriod } from './period'
import { TRANSACTION_TYPES, type TransactionFilters } from './types'

/** Uma data válida YYYY-MM-DD; qualquer outra coisa escrita à mão no endereço é ignorada. */
const date = (value: string | null) =>
  value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined

const oneOf = <T extends string>(options: readonly T[], value: string | null) =>
  options.find((option) => option === value)

/** No endereço, "Todo o período" escreve-se assim: sem datas, a lista abre no mês atual. */
const ALL = 'all'

/**
 * Os filtros vivem no endereço: recarregar a página ou partilhar o link mantém-nos. Sem período
 * no endereço, a lista abre no mês atual (`today`, YYYY-MM-DD), como no Figma.
 */
export function useTransactionFilters(today: string) {
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page'))
  const from = date(params.get('from'))
  const to = date(params.get('to'))
  const all = params.get('period') === ALL
  // o mês atual só quando o endereço não diz nada sobre o período
  const defaultPeriod = !from && !to && !all
  const period = defaultPeriod ? monthPeriod(today) : { from, to }
  const filters: TransactionFilters = {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    sort: oneOf(['date', 'amount'], params.get('sort')),
    direction: oneOf(['asc', 'desc'], params.get('direction')),
    accountId: params.get('accountId') || undefined,
    categoryId: params.get('categoryId') || undefined,
    type: oneOf(TRANSACTION_TYPES, params.get('type')),
    ...period,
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
      if ('from' in patch || 'to' in patch) {
        // sem nenhuma das datas é "Todo o período"; com uma delas, o período é o escolhido
        if (next.get('from') || next.get('to')) next.delete('period')
        else next.set('period', ALL)
      }
      return next
    }, options)

  return { filters, defaultPeriod, update, clear: () => setParams({}) }
}
