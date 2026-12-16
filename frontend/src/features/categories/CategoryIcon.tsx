import { createElement } from 'react'
import { cn } from '@/lib/utils'
import { categoryIcon } from './icon'
import type { Category } from './tree'

export function CategoryIcon({ category }: { category: Pick<Category, 'name' | 'kind'> }) {
  return (
    <span
      className={cn(
        'shrink-0 rounded-md p-1.5',
        category.kind === 'INCOME' ? 'bg-accent text-accent-foreground' : 'bg-muted',
      )}
    >
      {createElement(categoryIcon(category.name), { 'aria-hidden': true, className: 'size-4' })}
    </span>
  )
}
