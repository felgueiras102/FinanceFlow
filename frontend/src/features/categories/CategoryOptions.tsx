import { Fragment } from 'react'
import { SelectItem } from '@/components/ui/select'
import { buildTree, type Category } from './tree'

const label = (c: Category) => (c.archived ? `${c.name} (arquivada)` : c.name)

/** Opções de um Select, com as subcategorias avançadas por baixo da mãe. */
export function CategoryOptions({ categories }: { categories: Category[] }) {
  return buildTree(categories).map((parent) => (
    <Fragment key={parent.id}>
      <SelectItem value={parent.id}>{label(parent)}</SelectItem>
      {parent.children.map((child) => (
        <SelectItem key={child.id} value={child.id} className="pl-5">
          {label(child)}
        </SelectItem>
      ))}
    </Fragment>
  ))
}
