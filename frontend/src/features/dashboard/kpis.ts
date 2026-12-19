import type { ReportSummary } from './types'

/** Quanto das receitas sobrou (net / receitas), em %. Sem receitas, `null`. */
export function savingsRate(income: string, net: string) {
  const total = Number(income)
  return total > 0 ? (Number(net) * 100) / total : null
}

/**
 * A variação da taxa de poupança face ao período anterior, em pontos percentuais. Calculada a
 * partir dos totais: o `change.net` da API é sobre o valor com sinal e engana quando o net
 * anterior era negativo. Sem receitas num dos períodos, `null`.
 */
export function savingsRateChange({ current, previous }: ReportSummary) {
  const now = savingsRate(current.income, current.net)
  const before = savingsRate(previous.income, previous.net)
  if (now === null || before === null) return null
  // com as taxas já arredondadas, como aparecem: 38,6 % e 38,6 % dá "igual a"
  return (Math.round(now * 10) - Math.round(before * 10)) / 10
}
