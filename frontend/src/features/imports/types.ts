/** UPLOADED: falta o mapeamento. VALIDATED: em revisão. Não confirmadas expiram em 24 h (#58). */
export type ImportStatus = 'UPLOADED' | 'VALIDATED' | 'CONFIRMED' | 'EXPIRED'
export const ROW_STATUSES = ['VALID', 'INVALID', 'DUPLICATE', 'SKIPPED', 'IMPORTED'] as const
export type RowStatus = (typeof ROW_STATUSES)[number]

export type ImportRow = {
  id: string
  /** A linha no ficheiro (1 = a primeira, o cabeçalho incluído). */
  rowNumber: number
  date: string | null // YYYY-MM-DD
  /** Decimal em string, com sinal: negativo = saída de dinheiro. */
  amount: string | null
  description: string
  status: RowStatus
  /** INVALID_DATE, INVALID_AMOUNT, ALREADY_IMPORTED…; o texto em português vem daqui. */
  errorCode: string | null
  /** Em inglês: só se usa quando o código não é conhecido. */
  errorMessage: string | null
  /** Duplicada que a pessoa mandou importar mesmo assim. */
  forced: boolean
  /** As células originais. */
  raw: string[]
  categoryId: string | null
  /** A categoria foi sugerida pela aplicação (#89), e não escolhida pela pessoa. */
  categorySuggested: boolean
}

export type Page<T> = { items: T[]; page: number; limit: number; total: number }

export const DATE_FORMATS = ['d/m/Y', 'd-m-Y', 'd.m.Y', 'Y-m-d'] as const
export type DateFormat = (typeof DATE_FORMATS)[number]
export type DecimalSeparator = ',' | '.'

/** Índices das colunas a começar em 0. Ou `amountColumn`, ou `debitColumn` e `creditColumn`. */
export type Mapping = {
  dateColumn: number
  descriptionColumn: number
  dateFormat: DateFormat
  /** A API devolve null nas colunas que o mapeamento não usa. */
  amountColumn?: number | null
  debitColumn?: number | null
  creditColumn?: number | null
  decimalSeparator: DecimalSeparator
  hasHeader: boolean
}

export type ImportSummary = {
  total: number
  valid: number
  invalid: number
  duplicate: number
  skipped: number
  imported: number
  /** Linhas válidas sem categoria: contadas na API, porque a página só tem parte delas. */
  uncategorized: number
  /** Sobre as linhas válidas. Decimais em string. */
  inflow: string
  outflow: string
  net: string
  firstDate: string | null
  lastDate: string | null
}

export type ImportBatch = {
  id: string
  status: ImportStatus
  filename: string
  accountId: string
  createdAt: string // ISO 8601
  confirmedAt: string | null
  encoding: string
  delimiter: string
  mapping: Mapping | null
  summary: ImportSummary
  /** As primeiras linhas do ficheiro; só enquanto está UPLOADED. */
  preview?: string[][]
  rows: Page<ImportRow>
}

export type ImportListItem = {
  id: string
  filename: string
  accountId: string
  status: ImportStatus
  createdAt: string
  totalRows: number
  valid: number
  invalid: number
  duplicate: number
  imported: number
}

export type UploadResult = {
  id: string
  status: 'UPLOADED'
  filename: string
  encoding: string
  delimiter: string
  totalRows: number
  preview: string[][]
}

export type RowAction = 'force' | 'skip' | 'unforce'
