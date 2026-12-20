import { useMemo } from 'react'
import { useSession } from '@/features/auth/useSession'
import { amountExample, amountInput, money, parseAmount } from './format'

/**
 * Locale, moeda e fuso do perfil, com os helpers de format.ts já ligados a eles. Antes de o
 * perfil chegar vale o pt-PT, a língua da app.
 */
export function useFormat() {
  const { data: me } = useSession()
  const locale = me?.locale ?? 'pt-PT'
  const currency = me?.baseCurrency ?? 'EUR'
  const timeZone = me?.timezone

  return useMemo(
    () => ({
      locale,
      currency,
      timeZone,
      money: (value: string | number, inCurrency = currency) => money(value, locale, inCurrency),
      parseAmount: (input: string) => parseAmount(input, locale),
      amountExample: (value: number) => amountExample(value, locale),
      amountInput: (value: string) => amountInput(value, locale),
    }),
    [locale, currency, timeZone],
  )
}
