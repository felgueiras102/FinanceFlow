import { money } from '@/lib/format'
import { cn } from '@/lib/utils'

type Props = {
  amount: string
  currency: string
  locale: string
  /** Entrada de dinheiro (+, verde) ou saída (−, vermelho). */
  inflow: boolean
  /** Riscado e sem cor (ex.: uma transação estornada). */
  struck?: boolean
}

/** Montante com cor e sinal: só a cor não chega para quem não a distingue. */
export function SignedAmount({ amount, currency, locale, inflow, struck = false }: Props) {
  return (
    <span
      className={cn(
        'font-semibold whitespace-nowrap tabular-nums',
        struck && 'line-through',
        !struck && (inflow ? 'text-sucesso-texto' : 'text-erro-texto'),
      )}
    >
      {/* "+ 1 450,00 €" (Figma): um espaço que não parte a linha entre o sinal e o valor */}
      {inflow ? '+' : '−'}&nbsp;{money(amount, locale, currency)}
    </span>
  )
}
