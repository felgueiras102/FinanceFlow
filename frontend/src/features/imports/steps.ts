import { ROW_STATUSES, type ImportStatus, type RowStatus } from './types'

export const STEPS = ['Carregar ficheiro', 'Mapear colunas', 'Rever', 'Confirmar'] as const
export const STEP_HINT = [
  'escolhe a conta e o ficheiro',
  'diz-nos o que é cada coluna',
  'rever antes de importar',
  'confirma',
] as const

export type View = 'mapping' | 'review' | 'confirm' | 'done' | 'expired'

/** O índice do passo de cada vista (0 a 3); a concluída e a expirada não têm passo. */
export const STEP_OF: Record<View, number | null> = {
  mapping: 1,
  review: 2,
  confirm: 3,
  done: null,
  expired: null,
}

/**
 * O passo deriva do estado do lote, por isso recarregar a página nunca perde o progresso.
 * `?step=` só escolhe entre os passos que o estado permite: voltar ao mapeamento a partir da
 * revisão, ou seguir para a confirmação.
 */
export function viewOf(status: ImportStatus, step: string | null): View {
  switch (status) {
    case 'UPLOADED':
      return 'mapping'
    case 'VALIDATED':
      return step === 'mapping' ? 'mapping' : step === 'confirm' ? 'confirm' : 'review'
    case 'CONFIRMED':
      return 'done'
    default:
      return 'expired'
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** O id de um lote vem do endereço: só um UUID é pedido à API. */
export const isUuid = (value: string) => UUID.test(value)

/** Os filtros da revisão vivem no endereço (?status=&page=). */
export function rowsParamsOf(params: URLSearchParams): { page: number; status?: RowStatus } {
  const page = Number(params.get('page'))
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    status: ROW_STATUSES.find((s) => s === params.get('status')),
  }
}
