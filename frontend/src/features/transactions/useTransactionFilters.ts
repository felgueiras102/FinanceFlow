import { useSearchParams } from 'react-router'
import { dateParam, pageParam, uuidParam } from '@/lib/search-params'
import { monthPeriod } from './period'
import { TRANSACTION_TYPES, type TransactionFilters } from './types'

/** O tamanho máximo da pesquisa na API. */
const MAX_SEARCH = 100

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
  const from = dateParam(params.get('from'))
  const to = dateParam(params.get('to'))
  const all = params.get('period') === ALL
  // o mês atual só quando o endereço não diz nada sobre o período
  const defaultPeriod = !from && !to && !all
  const period = defaultPeriod ? monthPeriod(today) : { from, to }
  const filters: TransactionFilters = {
    page: pageParam(params.get('page')),
    sort: oneOf(['date', 'amount'], params.get('sort')),
    direction: oneOf(['asc', 'desc'], params.get('direction')),
    accountId: uuidParam(params.get('accountId')),
    categoryId: uuidParam(params.get('categoryId')),
    type: oneOf(TRANSACTION_TYPES, params.get('type')),
    ...period,
    q: params.get('q')?.slice(0, MAX_SEARCH) || undefined,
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
