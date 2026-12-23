import { useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useReturnFocus } from '@/lib/use-return-focus'
import { cn } from '@/lib/utils'
import { useUnarchiveCategory } from './api'
import { ArchiveCategoryDialog } from './ArchiveCategoryDialog'
import { CategoryFormDialog } from './CategoryFormDialog'
import type { Category } from './tree'

type DialogName = 'edit' | 'child' | 'archive'

type Props = {
  category: Category
  all: Category[]
  /** O nome, ou o botão que abre e fecha as subcategorias. */
  children: ReactNode
}

/** Uma linha da árvore, com as ações em texto. */
export function CategoryRow({ category, all, children }: Props) {
  const [dialog, setDialog] = useState<DialogName | null>(null)
  const unarchive = useUnarchiveCategory()
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()

  const action = (
    name: DialogName,
    label: string,
    className = 'font-normal text-muted-foreground',
  ) => (
    <Button
      variant="link"
      size="sm"
      aria-label={`${label}: ${category.name}`}
      className={cn('px-0', className)}
      onClick={(event) => {
        opener.current = event.currentTarget
        setDialog(name)
      }}
    >
      {label}
    </Button>
  )
  const dialogProps = (name: DialogName) => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => !open && setDialog(null),
    onCloseAutoFocus,
    all,
  })

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-4 py-1.5',
        category.archived && 'text-muted-foreground',
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {children}
        {category.archived && <Badge variant="secondary">Arquivada</Badge>}
      </div>
      <div className="ml-auto flex gap-4">
        {action('edit', 'Editar', 'font-semibold text-texto-destaque')}
        {!category.archived && !category.parentId && action('child', 'Nova subcategoria')}
        {category.archived ? (
          <Button
            variant="link"
            size="sm"
            aria-label={`Reativar: ${category.name}`}
            className="px-0 font-normal text-muted-foreground"
            disabled={unarchive.isPending}
            onClick={() => unarchive.mutate(category.id)}
          >
            Reativar
          </Button>
        ) : (
          action('archive', 'Arquivar')
        )}
      </div>

      <CategoryFormDialog {...dialogProps('edit')} category={category} kind={category.kind} />
      <CategoryFormDialog {...dialogProps('child')} kind={category.kind} parentId={category.id} />
      <ArchiveCategoryDialog {...dialogProps('archive')} category={category} />
    </div>
  )
}
