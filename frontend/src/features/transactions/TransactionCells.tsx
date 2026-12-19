import { ArrowLeftRight } from 'lucide-react'
import { SignedAmount } from '@/components/SignedAmount'
import { CategoryIcon } from '@/features/categories/CategoryIcon'
import type { Category } from '@/features/categories/tree'
import { cn } from '@/lib/utils'
import { isInflow, type TransactionType } from './types'

type CategoryProps = {
  /** Sem ela e sem ser transferência, as categorias ainda estão a carregar. */
  category?: Pick<Category, 'name' | 'kind'>
  isTransfer: boolean
}

export function TransactionCategoryIcon({ category, isTransfer }: CategoryProps) {
  if (category) return <CategoryIcon category={category} />
  if (!isTransfer) return null
  return (
    <span className="shrink-0 rounded-md bg-muted p-1.5">
      <ArrowLeftRight aria-hidden="true" className="size-4" />
    </span>
  )
}

/** O ícone e o nome da categoria, ou "Transferência". */
export function TransactionCategory(props: CategoryProps) {
  return (
    <div className="flex items-center gap-2.5">
      <TransactionCategoryIcon {...props} />
      {props.isTransfer ? 'Transferência' : props.category?.name}
    </div>
  )
}

/** A descrição, riscada quando a transação foi estornada. */
export function TransactionDescription({
  description,
  reversed,
}: {
  description: string
  reversed: boolean
}) {
  if (!description) return <span className="text-muted-foreground">Sem descrição</span>
  return (
    <span className={cn('font-medium wrap-anywhere', reversed && 'line-through')}>
      {description}
    </span>
  )
}

type AmountProps = {
  amount: string
  currency: string
  type: TransactionType
  reversed: boolean
  locale: string
}

export function TransactionAmount({ amount, currency, type, reversed, locale }: AmountProps) {
  return (
    <SignedAmount
      amount={amount}
      currency={currency}
      locale={locale}
      inflow={isInflow(type)}
      struck={reversed}
    />
  )
}
