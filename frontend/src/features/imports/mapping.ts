import type { DateFormat, DecimalSeparator, Mapping } from './types'

export const ROLES = ['date', 'description', 'amount', 'debit', 'credit', 'ignore'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABEL: Record<Role, string> = {
  date: 'Data',
  description: 'Descrição',
  amount: 'Valor',
  debit: 'Débito',
  credit: 'Crédito',
  ignore: 'Ignorar',
}

export const DATE_FORMAT_LABEL: Record<DateFormat, string> = {
  'd/m/Y': 'dd/mm/aaaa',
  'd-m-Y': 'dd-mm-aaaa',
  'd.m.Y': 'dd.mm.aaaa',
  'Y-m-d': 'aaaa-mm-dd',
}

export const DECIMAL_LABEL: Record<DecimalSeparator, string> = {
  ',': 'Vírgula (1.234,56)',
  '.': 'Ponto (1,234.56)',
}

const DELIMITER_LABEL: Record<string, string> = {
  ';': 'Ponto e vírgula ( ; )',
  ',': 'Vírgula ( , )',
  '\t': 'Tabulação',
  '|': 'Barra vertical ( | )',
}
export const delimiterLabel = (delimiter: string) => DELIMITER_LABEL[delimiter] ?? `«${delimiter}»`

/** "Descrição" → "descricao": os bancos escrevem os cabeçalhos de muitas maneiras. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()

const GUESS: [RegExp, Role][] = [
  [/^data|date/, 'date'],
  [/^valor|montante|amount|importancia/, 'amount'],
  [/debito|debit/, 'debit'],
  [/credito|credit/, 'credit'],
  [/descri|movimento|historico|description/, 'description'],
]

/** Cada papel só numa coluna: a primeira que corresponde (ex.: "Data mov." antes de "Data valor"). */
export function guessRoles(header: string[]): Role[] {
  const used = new Set<Role>()
  return header.map((name) => {
    const role = GUESS.find(([re]) => re.test(plain(name)))?.[1]
    if (!role || used.has(role)) return 'ignore'
    used.add(role)
    return role
  })
}

/** Dá a `role` à coluna `index` e tira-a das outras: cada papel (menos "Ignorar") é de uma só. */
export function assignRole(roles: Role[], index: number, role: Role): Role[] {
  return roles.map((current, i) => {
    if (i === index) return role
    if (role !== 'ignore' && current === role) return 'ignore'
    // Valor e Débito/Crédito não vão juntos
    if (role === 'amount' && (current === 'debit' || current === 'credit')) return 'ignore'
    if ((role === 'debit' || role === 'credit') && current === 'amount') return 'ignore'
    return current
  })
}

/** Os papéis de um mapeamento já guardado (ao voltar da revisão). */
export function rolesFromMapping(mapping: Mapping, columns: number): Role[] {
  const roles: Role[] = Array.from({ length: columns }, () => 'ignore')
  const set = (index: number | null | undefined, role: Role) => {
    if (index != null && index >= 0 && index < columns) roles[index] = role
  }
  set(mapping.dateColumn, 'date')
  set(mapping.descriptionColumn, 'description')
  set(mapping.amountColumn, 'amount')
  set(mapping.debitColumn, 'debit')
  set(mapping.creditColumn, 'credit')
  return roles
}

type Extra = Pick<Mapping, 'dateFormat' | 'decimalSeparator' | 'hasHeader'>

/** O mapeamento para a API, ou a frase que explica o que falta. */
export function toMapping(roles: Role[], extra: Extra): Mapping | string {
  const col = (role: Role) => roles.indexOf(role)
  if (col('date') < 0 || col('description') < 0) return 'Indica a coluna da data e a da descrição.'
  const hasAmount = col('amount') >= 0
  const hasDebitCredit = col('debit') >= 0 && col('credit') >= 0
  if (hasAmount === hasDebitCredit) return 'Indica a coluna do valor, ou as de débito e crédito.'
  return {
    ...extra,
    dateColumn: col('date'),
    descriptionColumn: col('description'),
    ...(hasAmount
      ? { amountColumn: col('amount') }
      : { debitColumn: col('debit'), creditColumn: col('credit') }),
  }
}

const DATE_PATTERNS: [RegExp, DateFormat][] = [
  [/^\d{1,2}\/\d{1,2}\/\d{4}$/, 'd/m/Y'],
  [/^\d{1,2}-\d{1,2}-\d{4}$/, 'd-m-Y'],
  [/^\d{1,2}\.\d{1,2}\.\d{4}$/, 'd.m.Y'],
  [/^\d{4}-\d{1,2}-\d{1,2}$/, 'Y-m-d'],
]

const dateFormatOf = (cell: string) => DATE_PATTERNS.find(([re]) => re.test(cell.trim()))?.[1]

/** Uma linha de cabeçalho não tem datas nem números. */
export const looksLikeHeader = (row: string[]) =>
  row.length > 0 &&
  row.every((cell) => !dateFormatOf(cell) && !/^[+-]?[\d\s.,]+(\s?€)?$/.test(cell.trim()))

/** O formato das datas de uma coluna; dd/mm/aaaa quando não se percebe. */
export function guessDateFormat(values: string[]): DateFormat {
  for (const value of values) {
    const format = dateFormatOf(value)
    if (format) return format
  }
  return 'd/m/Y'
}

/** "1.234,56" e "-12,30" → vírgula; "1,234.56" e "12.30" → ponto. Vírgula na dúvida (PT). */
export function guessDecimalSeparator(values: string[]): DecimalSeparator {
  for (const raw of values) {
    const value = raw.replace(/[\s€]/g, '')
    const match = /[.,](\d+)$/.exec(value)
    if (!match) continue
    const separator = value[match.index] as DecimalSeparator
    // "1.234" ou "1,234": três casas parecem milhares; não decide
    if (match[1].length !== 3) return separator
  }
  return ','
}
