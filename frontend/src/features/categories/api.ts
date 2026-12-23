import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiFetch, type Problem } from '@/lib/api'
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

/** Onde aparecem o nome de uma categoria, a mãe dela e o que lhe pertence. */
const CATEGORY_KEYS = [
  'categories',
  'transactions',
  'budgets',
  'dashboard',
  'reports',
  'recurrence-rules',
]

const invalidateCategories = (qc: QueryClient) => {
  for (const key of CATEGORY_KEYS) void qc.invalidateQueries({ queryKey: [key] })
}

export function useCreateCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateCategoryBody) =>
      apiFetch<Category>('/categories', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success('Categoria criada.')
      // uma categoria nova ainda não tem nada
      void qc.invalidateQueries({ queryKey: ['categories'] })
    },
  })
}

export function useUpdateCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateCategoryBody) =>
      apiFetch<Category>(`/categories/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success('Categoria atualizada.')
      invalidateCategories(qc)
    },
  })
}

const archivedMessage = (moved: number) => {
  if (moved === 0) return 'Categoria arquivada.'
  return `Categoria arquivada; ${moved} ${moved === 1 ? 'transação movida' : 'transações movidas'}.`
}

const unarchiveError = (problem: Problem) => {
  if (problem.code === 'CATEGORY_NAME_TAKEN') {
    return 'Já existe uma categoria com este nome. Muda o nome de uma delas e tenta de novo.'
  }
  if (problem.detail === 'Parent is archived.') return 'Reativa primeiro a categoria-mãe.'
  return 'Não foi possível reativar a categoria. Tenta novamente.'
}

export function useUnarchiveCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<Category>(`/categories/${id}/unarchive`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Categoria reativada.')
      invalidateCategories(qc)
    },
    onError: (e) => toast.error(unarchiveError(e.problem)),
  })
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
      // as transações e as recorrências podem ter mudado de categoria
      invalidateCategories(qc)
    },
  })
}
