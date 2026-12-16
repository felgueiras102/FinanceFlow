import { expect, test } from 'vitest'
import { buildTree, parentOptions, type Category } from './tree'

const c = (id: string, name: string, parentId: string | null = null): Category => ({
  id,
  name,
  kind: 'EXPENSE',
  parentId,
  archived: false,
})

test('groups children under the parent and sorts by name', () => {
  const tree = buildTree([
    c('2', 'Transportes'),
    c('1', 'Casa'),
    c('3', 'Renda', '1'),
    c('4', 'Água', '1'),
  ])
  expect(tree.map((n) => n.name)).toEqual(['Casa', 'Transportes'])
  expect(tree[0].children.map((n) => n.name)).toEqual(['Água', 'Renda'])
})

test('a child whose parent is not in the list becomes a root', () => {
  expect(buildTree([c('3', 'Renda', 'archived-parent')]).map((n) => n.name)).toEqual(['Renda'])
})

test('only active top-level categories of the same kind can be a parent', () => {
  const home = c('1', 'Casa')
  const all: Category[] = [
    home,
    c('2', 'Renda', '1'),
    c('3', 'Lazer'),
    { ...c('4', 'Salário'), kind: 'INCOME' },
    { ...c('5', 'Antiga'), archived: true },
  ]
  expect(parentOptions(all, 'EXPENSE').map((o) => o.name)).toEqual(['Casa', 'Lazer'])
  expect(parentOptions(all, 'EXPENSE', home).map((o) => o.name)).toEqual(['Lazer'])
  expect(parentOptions(all, 'EXPENSE', c('6', 'Filha', '5')).map((o) => o.name)).toContain('Antiga')
})
