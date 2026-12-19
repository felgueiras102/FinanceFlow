import { useSearchParams } from 'react-router'
import { useSession } from '@/features/auth/useSession'
import { today as todayIn } from '@/lib/format'
import { currentPeriod, type Period } from './period'

/** Uma data válida YYYY-MM-DD; qualquer outra coisa escrita à mão no endereço é ignorada. */
const date = (value: string | null) =>
  value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined

/**
 * O período vive no endereço (`?from=&to=`, as mesmas chaves das Transações): recarregar,
 * partilhar ou mudar de página mantém-no. Sem as duas datas, é o mês atual no fuso do utilizador.
 */
export function usePeriod(): [Period, (period: Period) => void] {
  const [params, setParams] = useSearchParams()
  const { data: me } = useSession()
  const [from, to] = [date(params.get('from')), date(params.get('to'))]

  let period: Period
  if (from && to) period = from <= to ? { from, to } : { from: to, to: from }
  else period = currentPeriod('month', todayIn(me?.timezone))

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
