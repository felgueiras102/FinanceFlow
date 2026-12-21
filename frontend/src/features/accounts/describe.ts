import { shortDate } from '@/lib/format'
import { ACCOUNT_TYPE_LABEL, type Account } from './types'

/** "PT50000201231234567890154" → "PT50 ···· 0154": o suficiente para a reconhecer. */
export const maskIban = (iban: string) => `${iban.slice(0, 4)} ···· ${iban.slice(-4)}`

/**
 * A linha por baixo do nome (Figma "Contas"): "CGD · PT50 ···· 4821", "CGD · conta poupança",
 * "Visa ···· 1190", "Dinheiro físico". Sem dados do banco, o tipo da conta.
 */
export function accountSubtitle({ type, institution, iban, cardLastDigits }: Account) {
  if (type === 'CASH') return 'Dinheiro físico'
  if (type === 'CREDIT_CARD') {
    const card = [institution, cardLastDigits && `···· ${cardLastDigits}`].filter(Boolean).join(' ')
    return card || ACCOUNT_TYPE_LABEL[type]
  }
  if (!institution && !iban) return ACCOUNT_TYPE_LABEL[type]
  const detail = iban ? maskIban(iban) : type === 'SAVINGS' ? 'conta poupança' : 'conta à ordem'
  return [institution, detail].filter(Boolean).join(' · ')
}

const DAY = 86_400_000

/** "Atualizado hoje · 86 movimentos", "Atualizado há 3 dias · 12 movimentos", "Sem movimentos". */
export function accountActivity(
  { transactionCount, lastTransactionDate }: Account,
  today: string,
  locale: string,
) {
  const count = `${transactionCount} ${transactionCount === 1 ? 'movimento' : 'movimentos'}`
  if (transactionCount === 0) return 'Sem movimentos'
  if (!lastTransactionDate) return count
  const days = Math.round((Date.parse(today) - Date.parse(lastTransactionDate)) / DAY)
  const when =
    days <= 0
      ? 'Atualizado hoje'
      : days === 1
        ? 'Atualizado ontem'
        : days <= 30
          ? `Atualizado há ${days} dias`
          : `Último movimento a ${shortDate(lastTransactionDate, locale, lastTransactionDate.slice(0, 4) !== today.slice(0, 4))}`
  return `${when} · ${count}`
}
