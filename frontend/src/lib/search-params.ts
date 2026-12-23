/**
 * Os valores do endereço que vão para a API. O que ela recusaria com 422 (escrito à mão, ou um link
 * estragado) é ignorado, em vez de dar uma página de erro.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (value: string) => UUID.test(value)

export const uuidParam = (value: string | null) => (value && isUuid(value) ? value : undefined)

/** Uma data YYYY-MM-DD que existe no calendário: o Date.parse aceita 31 de fevereiro. */
export function dateParam(value: string | null): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return undefined
  const date = new Date(`${value}T00:00:00Z`)
  const exists = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
  return exists ? value : undefined
}

const MAX_PAGE = 1_000_000

export function pageParam(value: string | null): number {
  const page = Number(value)
  return Number.isInteger(page) && page > 0 && page <= MAX_PAGE ? page : 1
}
