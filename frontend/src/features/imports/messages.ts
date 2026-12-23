import { ApiError, SESSION_EXPIRED } from '@/lib/api'
import { DATE_FORMAT_LABEL } from './mapping'
import type { ImportRow, Mapping } from './types'

export const MAX_BYTES = 5 * 1024 * 1024

/** Uma mensagem com título e explicação: o que está errado e como resolver. */
export type Problem = { title: string; description: string }

const cell = (row: ImportRow, index: number | null | undefined) =>
  index == null ? '' : (row.raw[index] ?? '').trim()

/** O texto do valor como vem no ficheiro: a primeira célula preenchida (valor, débito, crédito). */
export function rawAmount(row: ImportRow, mapping: Mapping | null) {
  if (!mapping) return ''
  return (
    [mapping.amountColumn, mapping.debitColumn, mapping.creditColumn]
      .map((index) => cell(row, index))
      .find(Boolean) ?? ''
  )
}

/**
 * O valor (com sinal, em decimal) de uma linha recusada por outra razão, como a data: a API não o
 * manda. `null` quando não se lê sem adivinhar.
 */
export function readAmount(row: ImportRow, mapping: Mapping | null): string | null {
  if (!mapping || row.errorCode === 'INVALID_AMOUNT') return null
  const filled = [mapping.amountColumn, mapping.debitColumn, mapping.creditColumn].filter((index) =>
    cell(row, index),
  )
  if (filled.length !== 1) return null
  const text = cell(row, filled[0]).replace(/[\s€]/g, '')
  const plain =
    mapping.decimalSeparator === ','
      ? text.replaceAll('.', '').replace(',', '.')
      : text.replaceAll(',', '')
  if (!/^[+-]?\d+(\.\d+)?$/.test(plain) || Number(plain) === 0) return null
  const digits = plain.replace(/^[+-]/, '')
  const outflow =
    filled[0] === mapping.debitColumn ||
    (filled[0] === mapping.amountColumn && plain.startsWith('-'))
  return outflow ? `-${digits}` : digits
}

/** "Conta à ordem" já diz que é uma conta: "a Conta à ordem", mas "a conta Poupança". */
const named = (name: string) => (/^conta\b/i.test(name) ? name : `conta ${name}`)
export const toAccount = (name: string) => `a ${named(name)}`
export const inAccount = (name: string) => `na ${named(name)}`

const DUPLICATE_CODES = ['ALREADY_IMPORTED', 'REPEATED_IN_FILE']

/** Duplicada, mesmo depois de a pessoa a mandar importar. */
export const isDuplicate = (row: ImportRow) =>
  row.status === 'DUPLICATE' ||
  row.forced ||
  (row.errorCode !== null && DUPLICATE_CODES.includes(row.errorCode))

/**
 * A razão de uma linha com erro ou duplicada, em português. A API manda um código e as células
 * originais; o `errorMessage` (em inglês) só aparece para um código que ainda não conhecemos.
 */
export function rowMessage(row: ImportRow, mapping: Mapping | null): string | null {
  if (!row.errorCode) return row.errorMessage
  switch (row.errorCode) {
    case 'INVALID_DATE': {
      const date = cell(row, mapping?.dateColumn)
      if (!date) return 'Falta a data.'
      return /^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(date)
        ? `A data ${date} não existe.`
        : `"${date}" não é uma data em ${DATE_FORMAT_LABEL[mapping?.dateFormat ?? 'd/m/Y']}.`
    }
    case 'BEFORE_OPENING_DATE': {
      const date = cell(row, mapping?.dateColumn)
      return `${date ? `A data ${date}` : 'A data'} é anterior à abertura da conta.`
    }
    case 'INVALID_AMOUNT': {
      const amount = rawAmount(row, mapping)
      return amount ? `O valor "${amount}" não é um número.` : 'Falta o valor.'
    }
    case 'ZERO_AMOUNT':
      return 'O valor é zero: não há nada para importar.'
    case 'MISSING_DESCRIPTION':
      return 'Falta a descrição.'
    case 'MISSING_COLUMN':
      return 'Esta linha tem menos colunas do que as outras.'
    case 'ALREADY_IMPORTED':
      return 'Já tens uma igual nesta conta.'
    case 'REPEATED_IN_FILE':
      return 'Aparece mais acima neste ficheiro.'
    default:
      return row.errorMessage ?? 'Esta linha tem um erro.'
  }
}

const isSpreadsheet = (name: string) => /\.(xlsx?|xlsm|ods|numbers)$/i.test(name)

/** Antes de enviar: o que se vê logo no browser. A API volta a verificar tudo. */
export function fileProblem(file: File): Problem | null {
  if (isSpreadsheet(file.name)) {
    return {
      title: 'Este ficheiro não é um CSV',
      description: `${file.name} é uma folha de Excel. Abre-a e guarda-a como CSV, ou descarrega o extrato em CSV no site do banco.`,
    }
  }
  if (!/\.(csv|txt)$/i.test(file.name)) {
    return {
      title: 'Este ficheiro não é um CSV',
      description: `${file.name} não é um ficheiro CSV. Descarrega o extrato em CSV no site do banco.`,
    }
  }
  if (file.size === 0) {
    return {
      title: 'O ficheiro está vazio',
      description: `${file.name} não tem nada. Volta a descarregar o extrato no site do banco.`,
    }
  }
  if (file.size > MAX_BYTES) return tooBig(file.name)
  return null
}

const tooBig = (name: string): Problem => ({
  title: 'O ficheiro é demasiado grande',
  description: `${name} passa dos 5 MB. Descarrega o extrato em períodos mais curtos, por exemplo um mês de cada vez.`,
})

/** Figma "ficheiro recusado": uma folha de Excel tem uma explicação própria. */
const notCsv = (name: string): Problem => ({
  title: 'Este ficheiro não é um CSV',
  description: isSpreadsheet(name)
    ? `${name} é uma folha de Excel. Abre-a e guarda-a como CSV, ou descarrega o extrato em CSV no site do banco.`
    : `${name} não é um ficheiro de texto CSV. Descarrega o extrato em CSV no site do banco.`,
})

/** As mensagens de cada `code` da API (#54). */
const BY_CODE: Record<string, (filename: string) => Problem> = {
  ACCOUNT_ARCHIVED: () => ({
    title: 'Esta conta está arquivada',
    description: 'Escolhe outra conta, ou reativa esta nas Contas.',
  }),
  FILE_MISSING: () => ({
    title: 'Falta o ficheiro',
    description: 'Escolhe o extrato em CSV e carrega-o outra vez.',
  }),
  FILE_EMPTY: (name) => ({
    title: 'O ficheiro está vazio',
    description: `${name} não tem linhas. Volta a descarregar o extrato no site do banco.`,
  }),
  FILE_BINARY: notCsv,
  // texto, mas não um extrato: HTML ou código numa descrição (recusado por segurança)
  FILE_NOT_CSV: (name) => ({
    title: 'Este ficheiro tem conteúdo que não aceitamos',
    description: `${name} tem HTML ou código (por exemplo, "<script>"), que não aparece num extrato do banco. Descarrega o extrato outra vez em CSV, ou retira essas linhas.`,
  }),
  FILE_TOO_LARGE: tooBig,
  SEPARATOR_NOT_DETECTED: () => ({
    title: 'Não encontrámos as colunas',
    description:
      'O ficheiro tem de separar as colunas com ponto e vírgula ( ; ) ou vírgula ( , ). Descarrega o extrato em CSV no site do banco.',
  }),
  TOO_MANY_COLUMNS: () => ({
    title: 'O ficheiro tem demasiadas colunas',
    description:
      'O ficheiro tem demasiadas colunas (máximo 100). Confirma que é o extrato do banco.',
  }),
  TOO_MANY_LINES: () => ({
    title: 'O ficheiro tem demasiadas linhas',
    description:
      'O máximo é 10 000 linhas. Descarrega o extrato em períodos mais curtos, por exemplo um mês de cada vez.',
  }),
  CSRF_INVALID: () => ({
    title: 'A tua sessão expirou',
    description: 'Recarrega a página e carrega o ficheiro outra vez.',
  }),
}

/** Sem `code` (ex.: uma API antiga): adivinha pelo texto em inglês. */
function byKeyword(text: string): string | undefined {
  if (/archiv/.test(text)) return 'ACCOUNT_ARCHIVED'
  if (/empty/.test(text)) return 'FILE_EMPTY'
  if (/10[\s,.]?000|too many|lines|rows/.test(text)) return 'TOO_MANY_LINES'
  if (/separator|delimiter/.test(text)) return 'SEPARATOR_NOT_DETECTED'
  if (/too large|5 ?mb|size/.test(text)) return 'FILE_TOO_LARGE'
  if (/binary|csv|mime|type/.test(text)) return 'FILE_BINARY'
  return undefined
}

/** A mensagem de um upload recusado pela API (ou pelo Nginx, no 413). */
export function uploadProblem(error: unknown, filename: string): Problem {
  if (!(error instanceof ApiError)) {
    return { title: 'Não foi possível carregar o ficheiro', description: 'Tenta de novo.' }
  }
  const { status, detail, errors, code } = error.problem
  if (code && BY_CODE[code]) return BY_CODE[code](filename)
  if (status === 0) {
    return {
      title: 'Não foi possível contactar a FinanceFlow',
      description: 'Verifica a ligação à internet e tenta de novo.',
    }
  }
  if (status === 413) return tooBig(filename)
  if (status === 429) {
    return {
      title: 'Demasiados ficheiros seguidos',
      description: 'Espera alguns minutos antes de carregares outro.',
    }
  }
  if (status === 404) {
    return {
      title: 'Esta conta já não existe',
      description: 'Escolhe outra conta e carrega o ficheiro de novo.',
    }
  }
  if (status === 422) {
    if (errors?.accountId) {
      return { title: 'Escolhe uma conta', description: 'A conta escolhida não é válida.' }
    }
    const text = [detail, ...Object.values(errors ?? {}).flat()].join(' ').toLowerCase()
    const guessed = byKeyword(text)
    if (guessed) return BY_CODE[guessed](filename)
    return {
      title: 'Não conseguimos ler o ficheiro',
      description: 'Confirma que é o extrato em CSV, tal como vem do site do banco.',
    }
  }
  return {
    title: 'Não foi possível carregar o ficheiro',
    description: 'Tenta de novo daqui a pouco.',
  }
}

const COLUMN_FIELDS = [
  'dateColumn',
  'descriptionColumn',
  'amountColumn',
  'debitColumn',
  'creditColumn',
]

type Conflict = 'expired' | 'not-editable' | 'not-mapped'

/**
 * Porque é que a importação recusou a alteração: pelo `code` (IMPORT_EXPIRED, IMPORT_NOT_EDITABLE,
 * IMPORT_NOT_MAPPED) e, sem ele, pelo 409 e pelo texto em inglês.
 */
export function importConflict(error: unknown): Conflict | undefined {
  if (!(error instanceof ApiError)) return undefined
  const { status, detail, code } = error.problem
  if (code === 'IMPORT_EXPIRED') return 'expired'
  if (code === 'IMPORT_NOT_EDITABLE') return 'not-editable'
  if (code === 'IMPORT_NOT_MAPPED') return 'not-mapped'
  if (status !== 409) return undefined
  if (/expired/i.test(detail ?? '')) return 'expired'
  if (/not (been )?mapped|map it first/i.test(detail ?? '')) return 'not-mapped'
  return 'not-editable'
}

/** Um mapeamento recusado, em português: o 422 vem por campo (errors.dateColumn…). */
export function mappingError(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Não foi possível guardar as colunas. Tenta de novo.'
  const { status, errors = {}, code } = error.problem
  if (code === 'CSRF_INVALID') return SESSION_EXPIRED
  if (status === 429) {
    return 'Fizeste demasiadas alterações ao mapeamento. Espera um pouco e tenta de novo.'
  }
  const conflict = importConflict(error)
  if (conflict === 'expired') return 'Esta importação expirou. Carrega o ficheiro outra vez.'
  if (conflict) return 'Esta importação já não pode ser mapeada. Carrega o ficheiro outra vez.'
  if (status === 422) {
    const messages = COLUMN_FIELDS.flatMap((field) => errors[field] ?? []).join(' ')
    if (/same|twice|more than once|distinct|different/i.test(messages)) {
      return 'Escolheste a mesma coluna para dois papéis. Cada coluna só pode ter um.'
    }
    if (/range|exist|out of|index/i.test(messages)) {
      return 'Há uma coluna escolhida que não existe no ficheiro. Revê as colunas.'
    }
    if (errors.amountColumn) return 'Indica a coluna do valor, ou as de débito e crédito.'
    if (errors.dateFormat) return 'Escolhe um formato de data da lista.'
    if (errors.decimalSeparator) return 'Escolhe se as casas decimais usam vírgula ou ponto.'
    return 'Há uma coluna escolhida que não serve. Revê as colunas.'
  }
  return 'Não foi possível guardar as colunas. Tenta de novo.'
}

/** Uma confirmação recusada: expirou, não está mapeada ou em revisão, ou a conta foi arquivada. */
export function confirmError(error: unknown, accountName: string): string {
  const generic = 'Não foi possível importar. Nada foi gravado; tenta de novo.'
  if (!(error instanceof ApiError)) return generic
  const { status, code } = error.problem
  if (code === 'CSRF_INVALID') return SESSION_EXPIRED
  if (code === 'ACCOUNT_ARCHIVED' || (!code && status === 422)) {
    return `A conta ${accountName} está arquivada. Reativa-a nas Contas para importares.`
  }
  switch (importConflict(error)) {
    case 'expired':
      return 'Esta importação expirou: nada foi importado. Carrega o ficheiro outra vez.'
    case 'not-mapped':
      return 'Ainda falta mapear as colunas antes de importar.'
    case 'not-editable':
      return 'Esta importação já não pode ser confirmada: mudou noutro separador.'
  }
  return generic
}

/** Uma ação numa linha (importar mesmo assim, ignorar, categoria) recusada pela API. */
export function rowActionError(error: unknown): string {
  if (problemCodeOf(error) === 'CSRF_INVALID') return SESSION_EXPIRED
  const conflict = importConflict(error)
  if (conflict === 'expired') return 'Esta importação expirou. Carrega o ficheiro outra vez.'
  if (conflict) return 'Esta importação já não está em revisão.'
  if (error instanceof ApiError && error.problem.status === 422) {
    return 'Não é possível fazer isso a esta linha.'
  }
  return 'Não foi possível guardar a alteração. Tenta de novo.'
}

/** Descartar recusado: já confirmada (noutro separador), já não existe, ou a sessão mudou. */
export function discardError(error: unknown): string {
  if (problemCodeOf(error) === 'CSRF_INVALID') return SESSION_EXPIRED
  if (error instanceof ApiError) {
    const { status, code } = error.problem
    if (code === 'IMPORT_ALREADY_CONFIRMED' || (!code && status === 409)) {
      return 'Esta importação já foi confirmada e as transações estão na conta. Já não pode ser descartada.'
    }
    if (status === 404) return 'Esta importação já não existe.'
  }
  return 'Não foi possível descartar a importação. Tenta de novo.'
}

const problemCodeOf = (error: unknown) =>
  error instanceof ApiError ? error.problem.code : undefined
