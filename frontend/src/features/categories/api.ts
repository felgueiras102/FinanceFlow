import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'
import type { Category } from './tree'

type CreateCategoryBody = Pick<Category, 'name' | 'kind' | 'parentId'>
/** `parentId: null` passa a categoria de topo; sem `parentId`, fica onde está. */
type UpdateCategoryBody = Pick<Category, 'id' | 'name'> & Partial<Pick<Category, 'parentId'>>
type ArchiveResult = { archived: boolean; movedTransactions: number }

export function useCategories(includeArchived = false) {
  return useQuery({
    queryKey: ['categories', { includeArchived }],
    queryFn: () => apiFetch<Category[]>(`/categories?includeArchived=${includeArchived}`),
  })
}

function useOnCategorySaved(message: string) {
  const qc = useQueryClient()
  return () => {
    toast.success(message)
    void qc.invalidateQueries({ queryKey: ['categories'] })
  }
}

export function useCreateCategory() {
  const onSuccess = useOnCategorySaved('Categoria criada')
  return useMutation({
    mutationFn: (body: CreateCategoryBody) =>
      apiFetch<Category>('/categories', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess,
  })
}

export function useUpdateCategory() {
  const onSuccess = useOnCategorySaved('Categoria atualizada')
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateCategoryBody) =>
      apiFetch<Category>(`/categories/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess,
  })
}

const archivedMessage = (moved: number) => {
  if (moved === 0) return 'Categoria arquivada'
  return `Categoria arquivada; ${moved} ${moved === 1 ? 'transação movida' : 'transações movidas'}`
}

/** O erro é mostrado por quem chama, dentro do diálogo. */
export function useArchiveCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reassignToCategoryId }: { id: string; reassignToCategoryId?: string }) =>
      apiFetch<ArchiveResult>(`/categories/${id}/archive`, {
        method: 'POST',
        body: JSON.stringify(reassignToCategoryId ? { reassignToCategoryId } : {}),
      }),
    onSuccess: ({ movedTransactions }) => {
      toast.success(archivedMessage(movedTransactions))
      // As transações podem ter mudado de categoria, e com elas os orçamentos e os relatórios.
      for (const key of ['categories', 'transactions', 'budgets', 'dashboard', 'reports']) {
        void qc.invalidateQueries({ queryKey: [key] })
      }
    },
  })
}
