import { useSearchParams } from 'react-router'
import { useSession } from '@/features/auth/useSession'
import { today as todayIn } from '@/lib/format'
import { dateParam } from '@/lib/search-params'
import { currentPeriod, type Period } from './period'

/** Os limites dos relatórios na API (PeriodRules): desde 1900 e menos de 5 anos seguidos. */
const EARLIEST = '1900-01-01'
const MAX_YEARS = 5

function accepted({ from, to }: Period) {
  const limit = String(Number(from.slice(0, 4)) + MAX_YEARS).padStart(4, '0') + from.slice(4)
  return from >= EARLIEST && to < limit
}

/**
 * O período vive no endereço (`?from=&to=`, as mesmas chaves das Transações): recarregar,
 * partilhar ou mudar de página mantém-no. Sem as duas datas, ou com um período que a API recusa, é o mês atual no fuso do utilizador.
 */
export function usePeriod(): [Period, (period: Period) => void] {
  const [params, setParams] = useSearchParams()
  const { data: me } = useSession()
  const [from, to] = [dateParam(params.get('from')), dateParam(params.get('to'))]

  const asked = from && to ? (from <= to ? { from, to } : { from: to, to: from }) : null
  const period = asked && accepted(asked) ? asked : currentPeriod('month', todayIn(me?.timezone))

  const setPeriod = (next: Period) =>
    setParams((prev) => {
      const search = new URLSearchParams(prev)
      search.set('from', next.from)
      search.set('to', next.to)
      search.delete('page') // nas Transações, outro período volta à primeira página
      return search
    })

  return [period, setPeriod]
}
