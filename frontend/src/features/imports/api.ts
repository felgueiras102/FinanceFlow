import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiFetch, ApiError } from '@/lib/api'
import { invalidateLedger } from '@/lib/invalidate-ledger'
import type {
  ImportBatch,
  ImportListItem,
  ImportRow,
  Mapping,
  Page,
  RowAction,
  RowStatus,
  UploadResult,
} from './types'
import { discardError, importConflict, rowActionError } from './messages'
import { isUuid } from '@/lib/search-params'

/** O caminho de um lote, com o id codificado. */
const batchPath = (id: string) => `/imports/${encodeURIComponent(id)}`

export type RowsParams = { page: number; status?: RowStatus }

/** O histórico, do mais recente para o mais antigo. */
export const useImports = (page: number) =>
  useQuery({
    queryKey: ['imports', 'list', page],
    queryFn: () => apiFetch<Page<ImportListItem>>(`/imports?page=${page}`),
    placeholderData: keepPreviousData,
  })

/** O lote, com o resumo e uma página das linhas (filtradas pelo estado). */
export const useImport = (id: string | undefined, params: RowsParams) =>
  useQuery({
    queryKey: ['imports', id, params],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(params.page) })
      if (params.status) qs.set('status', params.status)
      return apiFetch<ImportBatch>(`${batchPath(id!)}?${qs}`)
    },
    // um id que não é um UUID nunca chega à API
    enabled: !!id && isUuid(id),
    placeholderData: keepPreviousData,
  })

/** Os erros ficam com quem chama: cada um tem a sua mensagem (Figma "ficheiro recusado"). */
export function useUploadCsv() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ file, accountId }: { file: File; accountId: string }) => {
      const body = new FormData()
      body.append('file', file)
      body.append('accountId', accountId)
      return apiFetch<UploadResult>('/imports/csv', { method: 'POST', body })
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['imports', 'list'] }),
  })
}

/** Ao acabar, o lote passa a VALIDATED e o assistente segue para a revisão. */
export function useMapImport(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (mapping: Mapping) =>
      apiFetch<{ id: string; status: 'VALIDATED' }>(`${batchPath(id)}/mapping`, {
        method: 'PUT',
        body: JSON.stringify(mapping),
      }),
    // espera pelo lote novo: o botão fica ocupado até a revisão aparecer
    onSuccess: () => qc.invalidateQueries({ queryKey: ['imports', id] }),
  })
}

/** 409: a importação já não está em revisão (confirmada noutro separador, ou expirou). */
function useOnRowError(id: string) {
  const qc = useQueryClient()
  return (e: ApiError) => {
    toast.error(rowActionError(e))
    // o lote mudou (expirou, foi confirmado, ou a linha já não aceita isto): volta a pedi-lo
    if (importConflict(e) || (e instanceof ApiError && e.problem.status === 422)) {
      void qc.invalidateQueries({ queryKey: ['imports', id] })
    }
  }
}

/** Importar mesmo assim (force), ignorar (skip) ou desfazer o "importar mesmo assim" (unforce). */
export function useRowAction(id: string) {
  const qc = useQueryClient()
  const onError = useOnRowError(id)
  return useMutation({
    mutationFn: ({ rowId, action }: { rowId: string; action: RowAction }) =>
      apiFetch<ImportRow>(`${batchPath(id)}/rows/${encodeURIComponent(rowId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      }),
    onError,
    // os contadores dos separadores e do botão mudam com a linha
    onSettled: () => qc.invalidateQueries({ queryKey: ['imports', id] }),
  })
}

/** Muda (ou limpa, com null) a categoria de uma linha. Deixa de ser "Sugerida". */
export function useRowCategory(id: string) {
  const qc = useQueryClient()
  const onError = useOnRowError(id)
  return useMutation({
    mutationFn: ({ rowId, categoryId }: { rowId: string; categoryId: string | null }) =>
      apiFetch<ImportRow>(`${batchPath(id)}/rows/${encodeURIComponent(rowId)}/category`, {
        method: 'PUT',
        body: JSON.stringify({ categoryId }),
      }),
    onError,
    onSettled: () => qc.invalidateQueries({ queryKey: ['imports', id] }),
  })
}

/**
 * Descarta uma importação por confirmar: a API apaga o lote, as linhas e o ficheiro. Uma já
 * confirmada é recusada (409 IMPORT_ALREADY_CONFIRMED); nos dois casos de erro o lote volta a ser
 * pedido, para se ver como está.
 */
export function useDiscardImport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(batchPath(id), { method: 'DELETE' }),
    onSuccess: (_, id) => {
      // sai já do histórico, sem esperar pelo pedido seguinte
      qc.setQueriesData<Page<ImportListItem>>({ queryKey: ['imports', 'list'] }, (page) =>
        page
          ? { ...page, items: page.items.filter((i) => i.id !== id), total: page.total - 1 }
          : page,
      )
      void qc.invalidateQueries({ queryKey: ['imports', 'list'] })
      // o lote aberto no assistente é tirado da cache por quem navega para fora dele
      qc.removeQueries({ queryKey: ['imports', id], type: 'inactive' })
      toast.success('Importação descartada.')
    },
    onError: (e: ApiError) => {
      toast.error(discardError(e))
      if (e.problem.status === 404 || e.problem.status === 409) {
        void qc.invalidateQueries({ queryKey: ['imports'] })
      }
    },
  })
}

/** Idempotente na API. Os erros ficam com quem chama (no cartão da confirmação). */
export function useConfirmImport(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () =>
      apiFetch<{ id: string; status: 'CONFIRMED'; imported: number }>(`${batchPath(id)}/confirm`, {
        method: 'POST',
      }),
    onSuccess: async () => {
      // saldos, transações, orçamentos, painel e relatórios
      void invalidateLedger(qc)
      await qc.invalidateQueries({ queryKey: ['imports'] })
    },
  })
}
