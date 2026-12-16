export type CategoryKind = 'INCOME' | 'EXPENSE'
export type Category = {
  id: string
  name: string
  kind: CategoryKind
  parentId: string | null
  archived: boolean
}
export type CategoryNode = Category & { children: Category[] }

export const KIND_LABEL: Record<CategoryKind, string> = {
  EXPENSE: 'Despesa',
  INCOME: 'Rendimento',
}
export const KIND_OPTIONS = (['EXPENSE', 'INCOME'] as const).map((value) => ({
  value,
  label: KIND_LABEL[value],
}))

const byName = (a: Category, b: Category) => a.name.localeCompare(b.name, 'pt')

export function buildTree(list: Category[]): CategoryNode[] {
  const ids = new Set(list.map((c) => c.id))
  // Uma filha cujo pai não veio na lista (ex.: filtrado) é tratada como raiz, para não desaparecer.
  const isRoot = (c: Category) => c.parentId === null || !ids.has(c.parentId)
  const roots = list.filter(isRoot).map((c) => ({ ...c, children: [] as Category[] }))
  const byId = new Map(roots.map((r) => [r.id, r]))
  for (const c of list) if (!isRoot(c)) byId.get(c.parentId!)?.children.push(c)
  roots.forEach((r) => r.children.sort(byName))
  return roots.sort(byName)
}

/** Categorias que podem ser mãe: do mesmo tipo, de 1.º nível, ativas e diferentes da própria. */
export const parentOptions = (all: Category[], kind: CategoryKind, editing?: Category) =>
  all
    .filter(
      (c) =>
        c.kind === kind &&
        c.parentId === null &&
        c.id !== editing?.id &&
        // a mãe atual fica na lista mesmo arquivada, para o campo não aparecer vazio
        (!c.archived || c.id === editing?.parentId),
    )
    .sort(byName)
