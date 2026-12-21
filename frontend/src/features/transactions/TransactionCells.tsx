import { ArrowLeftRight, Tag } from 'lucide-react'
import { SignedAmount } from '@/components/SignedAmount'
import { CategoryIcon } from '@/features/categories/CategoryIcon'
import type { Category } from '@/features/categories/tree'
import { cn } from '@/lib/utils'
import { splitNote } from './note'
import { isInflow, type TransactionType } from './types'

type CategoryProps = {
  /** Sem ela e sem ser transferência, as categorias ainda estão a carregar. */
  category?: Pick<Category, 'name' | 'kind'>
  isTransfer: boolean
  /** Sem categoria de propósito (ex.: uma importada), e não por as categorias estarem a carregar. */
  uncategorized?: boolean
}

export function TransactionCategoryIcon({ category, isTransfer, uncategorized }: CategoryProps) {
  if (category) return <CategoryIcon category={category} />
  if (isTransfer) {
    return (
      <span className="shrink-0 rounded-md bg-muted p-1.5">
        <ArrowLeftRight aria-hidden="true" className="size-4" />
      </span>
    )
  }
  // um ícone neutro, para as linhas sem categoria ficarem alinhadas com as outras
  if (uncategorized) {
    return (
      <span className="shrink-0 rounded-md bg-muted p-1.5 text-muted-foreground">
        <Tag aria-hidden="true" className="size-4" />
      </span>
    )
  }
  return null
}

/** O ícone e o nome da categoria, "Transferência" ou "Sem categoria". */
export function TransactionCategory(props: CategoryProps) {
  return (
    <div className="flex items-center gap-2.5">
      <TransactionCategoryIcon {...props} />
      {props.isTransfer ? (
        'Transferência'
      ) : props.uncategorized ? (
        <span className="text-muted-foreground">Sem categoria</span>
      ) : (
        props.category?.name
      )}
    </div>
  )
}

/**
 * A descrição, riscada quando a transação foi estornada. Com `withNote`, a nota (depois do " · ")
 * fica numa segunda linha, mais pequena, como na lista do Figma "Transações".
 */
export function TransactionDescription({
  description,
  reversed,
  withNote = false,
}: {
  description: string
  reversed: boolean
  withNote?: boolean
}) {
  if (!description) return <span className="text-muted-foreground">Sem descrição</span>
  const [title, note] = withNote ? splitNote(description) : [description, undefined]
  return (
    <>
      <span className={cn('font-medium wrap-anywhere', reversed && 'line-through')}>{title}</span>
      {note && (
        <span className="block text-xs font-normal text-muted-foreground wrap-anywhere">
          <span className="sr-only"> · </span>
          {note}
        </span>
      )}
    </>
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
