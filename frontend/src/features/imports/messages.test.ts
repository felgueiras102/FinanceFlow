import { describe, expect, test } from 'vitest'
import { ApiError, SESSION_EXPIRED, type Problem } from '@/lib/api'
import { dateRangePhrase, fileSize, uploadedAt } from './format'
import {
  confirmError,
  discardError,
  fileProblem,
  importConflict,
  mappingError,
  rawAmount,
  rowActionError,
  rowMessage,
  uploadProblem,
} from './messages'
import type { ImportRow, Mapping } from './types'

const api = (p: Partial<Problem> & { status: number }) => new ApiError({ title: 'x', ...p })

const mapping: Mapping = {
  dateColumn: 0,
  descriptionColumn: 1,
  amountColumn: 2,
  dateFormat: 'd/m/Y',
  decimalSeparator: ',',
  hasHeader: true,
}

const row = (
  errorCode: string | null,
  raw: string[],
  rest: Partial<ImportRow> = {},
): ImportRow => ({
  id: 'r',
  rowNumber: 3,
  date: null,
  amount: null,
  description: raw[1] ?? '',
  status: 'INVALID',
  errorCode,
  errorMessage: 'English message.',
  forced: false,
  raw,
  categoryId: null,
  categorySuggested: false,
  ...rest,
})

describe('rowMessage', () => {
  test('explains the error in Portuguese with the value from the file', () => {
    expect(rowMessage(row('INVALID_DATE', ['31/02/2026', 'MEO', '-42,99']), mapping)).toBe(
      'A data 31/02/2026 não existe.',
    )
    expect(rowMessage(row('INVALID_DATE', ['ontem', 'MEO', '-42,99']), mapping)).toBe(
      '"ontem" não é uma data em dd/mm/aaaa.',
    )
    expect(rowMessage(row('INVALID_AMOUNT', ['03/02/2026', 'LEVANTAMENTO', 'abc']), mapping)).toBe(
      'O valor "abc" não é um número.',
    )
    expect(
      rowMessage(row('BEFORE_OPENING_DATE', ['28/01/2026', 'RENDA', '-650,00']), mapping),
    ).toBe('A data 28/01/2026 é anterior à abertura da conta.')
    expect(rowMessage(row('ALREADY_IMPORTED', ['05/02/2026', 'GINASIO', '-34,90']), mapping)).toBe(
      'Já tens uma igual nesta conta.',
    )
  })

  test('reads the debit or credit column when there is no amount column', () => {
    const debitCredit: Mapping = {
      ...mapping,
      amountColumn: undefined,
      debitColumn: 2,
      creditColumn: 3,
    }
    expect(rowMessage(row('INVALID_AMOUNT', ['01/03/2026', 'X', '', '1,2,3']), debitCredit)).toBe(
      'O valor "1,2,3" não é um número.',
    )
  })

  test('with debit/credit columns (amountColumn null from the API), quotes the filled cell', () => {
    const apiMapping: Mapping = {
      dateColumn: 0,
      descriptionColumn: 2,
      amountColumn: null,
      debitColumn: 3,
      creditColumn: 4,
      dateFormat: 'd/m/Y',
      decimalSeparator: ',',
      hasHeader: true,
    }
    const levantamento = row(
      'INVALID_AMOUNT',
      ['06/03/2026', '06/03/2026', 'LEVANTAMENTO MB', 'abc', '', '7.400,00'],
      { errorMessage: 'Invalid amount "abc".', amount: null },
    )
    expect(rowMessage(levantamento, apiMapping)).toBe('O valor "abc" não é um número.')
    expect(rawAmount(levantamento, apiMapping)).toBe('abc')
    const credit = row('INVALID_AMOUNT', ['06/03/2026', '', 'X', '', '1,2,3', ''])
    expect(rawAmount(credit, apiMapping)).toBe('1,2,3')
  })

  test('falls back to the API message for an unknown code', () => {
    expect(rowMessage(row('SOMETHING_NEW', []), mapping)).toBe('English message.')
    expect(rowMessage(row(null, [], { errorMessage: null }), mapping)).toBeNull()
  })
})

describe('fileProblem', () => {
  const file = (name: string, size = 10) => new File(['x'.repeat(size)], name)

  test('a spreadsheet is not a CSV', () => {
    expect(fileProblem(file('movimentos.xlsx'))).toEqual({
      title: 'Este ficheiro não é um CSV',
      description:
        'movimentos.xlsx é uma folha de Excel. Abre-a e guarda-a como CSV, ou descarrega o extrato em CSV no site do banco.',
    })
  })

  test('empty and too large files', () => {
    expect(fileProblem(file('extrato.csv', 0))?.title).toBe('O ficheiro está vazio')
    expect(fileProblem(file('extrato.csv', 5 * 1024 * 1024 + 1))?.title).toBe(
      'O ficheiro é demasiado grande',
    )
    expect(fileProblem(file('extrato.csv'))).toBeNull()
  })
})

describe('uploadProblem', () => {
  const problem = (status: number, detail?: string, errors?: Record<string, string[]>) =>
    uploadProblem(new ApiError({ title: 'x', status, detail, errors }), 'extrato.csv').title

  test('maps each rejection to a Portuguese message', () => {
    expect(problem(413)).toBe('O ficheiro é demasiado grande')
    expect(problem(429)).toBe('Demasiados ficheiros seguidos')
    expect(problem(422, 'The file looks binary, not CSV.')).toBe('Este ficheiro não é um CSV')
    expect(problem(422, undefined, { file: ['The file is empty.'] })).toBe('O ficheiro está vazio')
    expect(problem(422, 'The file has more than 10000 lines.')).toBe(
      'O ficheiro tem demasiadas linhas',
    )
    expect(problem(422, 'Could not detect the column separator.')).toBe(
      'Não encontrámos as colunas',
    )
    expect(problem(422, 'Account is archived.')).toBe('Esta conta está arquivada')
    expect(problem(422, 'Something else.')).toBe('Não conseguimos ler o ficheiro')
    expect(problem(0)).toBe('Não foi possível contactar a FinanceFlow')
  })

  test('prefers the stable code to the English text', () => {
    const fileError = (code: string, filename = 'extrato.csv') =>
      uploadProblem(
        api({
          status: 422,
          code,
          detail: 'The request contains invalid fields.',
          errors: { file: ['Something in English.'] },
        }),
        filename,
      )
    expect(fileError('FILE_BINARY', 'movimentos.xlsx')).toEqual({
      title: 'Este ficheiro não é um CSV',
      description:
        'movimentos.xlsx é uma folha de Excel. Abre-a e guarda-a como CSV, ou descarrega o extrato em CSV no site do banco.',
    })
    expect(fileError('FILE_BINARY').description).toBe(
      'extrato.csv não é um ficheiro de texto CSV. Descarrega o extrato em CSV no site do banco.',
    )
    // HTML numa descrição: recusado, mas sem dizer que o ficheiro é binário
    expect(fileError('FILE_NOT_CSV')).toEqual({
      title: 'Este ficheiro tem conteúdo que não aceitamos',
      description:
        'extrato.csv tem HTML ou código (por exemplo, "<script>"), que não aparece num extrato do banco. Descarrega o extrato outra vez em CSV, ou retira essas linhas.',
    })
    expect(fileError('FILE_EMPTY').title).toBe('O ficheiro está vazio')
    expect(fileError('FILE_TOO_LARGE').title).toBe('O ficheiro é demasiado grande')
    expect(fileError('FILE_MISSING').title).toBe('Falta o ficheiro')
    expect(fileError('TOO_MANY_LINES').title).toBe('O ficheiro tem demasiadas linhas')
    expect(fileError('TOO_MANY_COLUMNS').description).toBe(
      'O ficheiro tem demasiadas colunas (máximo 100). Confirma que é o extrato do banco.',
    )
    expect(fileError('SEPARATOR_NOT_DETECTED').title).toBe('Não encontrámos as colunas')
    expect(fileError('ACCOUNT_ARCHIVED').title).toBe('Esta conta está arquivada')
    expect(uploadProblem(api({ status: 403, code: 'CSRF_INVALID' }), 'x.csv').title).toBe(
      'A tua sessão expirou',
    )
    expect(
      uploadProblem(api({ status: 422, errors: { accountId: ['Not a UUID.'] } }), 'x.csv').title,
    ).toBe('Escolhe uma conta')
  })
})

describe('mappingError', () => {
  test('explains each refusal in Portuguese', () => {
    const field = (errors: Record<string, string[]>) => mappingError(api({ status: 422, errors }))
    expect(field({ dateColumn: ['The same column cannot be used twice.'] })).toBe(
      'Escolheste a mesma coluna para dois papéis. Cada coluna só pode ter um.',
    )
    expect(
      field({ amountColumn: ['Use amountColumn, or debitColumn together with creditColumn.'] }),
    ).toBe('Indica a coluna do valor, ou as de débito e crédito.')
    expect(field({ descriptionColumn: ['Column 9 is out of range.'] })).toBe(
      'Há uma coluna escolhida que não existe no ficheiro. Revê as colunas.',
    )
    expect(mappingError(api({ status: 409, detail: 'This import has expired.' }))).toBe(
      'Esta importação expirou. Carrega o ficheiro outra vez.',
    )
    expect(mappingError(api({ status: 403, code: 'CSRF_INVALID' }))).toBe(SESSION_EXPIRED)
    expect(mappingError(api({ status: 429, title: 'Too Many Requests' }))).toBe(
      'Fizeste demasiadas alterações ao mapeamento. Espera um pouco e tenta de novo.',
    )
  })
})

describe('confirmError', () => {
  test('explains each refusal in Portuguese', () => {
    expect(confirmError(api({ status: 409, detail: 'This import has expired.' }), 'X')).toBe(
      'Esta importação expirou: nada foi importado. Carrega o ficheiro outra vez.',
    )
    expect(confirmError(api({ status: 409, detail: 'Import is not ready.' }), 'X')).toBe(
      'Esta importação já não pode ser confirmada: mudou noutro separador.',
    )
    expect(confirmError(api({ status: 422, code: 'ACCOUNT_ARCHIVED' }), 'Conta à ordem')).toBe(
      'A conta Conta à ordem está arquivada. Reativa-a nas Contas para importares.',
    )
    expect(confirmError(api({ status: 403, code: 'CSRF_INVALID' }), 'X')).toBe(SESSION_EXPIRED)
  })
})

describe('format', () => {
  test('file sizes', () => {
    expect(fileSize(3 * 1024, 'pt-PT')).toBe('3 KB')
    expect(fileSize(1.5 * 1024 * 1024, 'pt-PT')).toBe('1,5 MB')
  })

  test('date ranges', () => {
    expect(dateRangePhrase('2026-03-01', '2026-03-12', 'pt-PT')).toBe(
      'entre 1 e 12 de março de 2026',
    )
    expect(dateRangePhrase('2026-02-28', '2026-03-03', 'pt-PT')).toBe(
      'entre 28 de fevereiro e 3 de março de 2026',
    )
    expect(dateRangePhrase('2025-12-30', '2026-01-02', 'pt-PT')).toBe(
      'entre 30 de dezembro de 2025 e 2 de janeiro de 2026',
    )
    expect(dateRangePhrase('2026-03-01', '2026-03-01', 'pt-PT')).toBe('a 1 de março de 2026')
  })

  test('upload time relative to today, in the user time zone', () => {
    const today = '2026-03-12'
    expect(uploadedAt('2026-03-12T10:14:00Z', 'pt-PT', 'Europe/Lisbon', today)).toBe('hoje, 10:14')
    expect(uploadedAt('2026-03-11T21:05:00Z', 'pt-PT', 'Europe/Lisbon', today)).toBe('ontem, 21:05')
    expect(uploadedAt('2026-03-02T18:20:00Z', 'pt-PT', 'Europe/Lisbon', today)).toBe(
      '02 mar, 18:20',
    )
    expect(uploadedAt('2025-03-02T18:20:00Z', 'pt-PT', 'Europe/Lisbon', today)).toBe(
      '02 mar 2025, 18:20',
    )
  })
})

describe('import conflict codes', () => {
  const coded = (code: string, status = 409) => api({ status, code, detail: 'Anything.' })

  test('the code wins over the English text', () => {
    expect(importConflict(coded('IMPORT_EXPIRED'))).toBe('expired')
    expect(importConflict(coded('IMPORT_NOT_EDITABLE'))).toBe('not-editable')
    expect(importConflict(coded('IMPORT_NOT_MAPPED'))).toBe('not-mapped')
    // sem código, o 409 e o texto continuam a servir
    expect(importConflict(api({ status: 409, detail: 'This import has expired.' }))).toBe('expired')
    expect(importConflict(api({ status: 409, detail: 'Import is not ready.' }))).toBe(
      'not-editable',
    )
    expect(importConflict(api({ status: 422 }))).toBeUndefined()
  })

  test('mapping, confirmation and row actions use them', () => {
    expect(mappingError(coded('IMPORT_EXPIRED'))).toBe(
      'Esta importação expirou. Carrega o ficheiro outra vez.',
    )
    expect(mappingError(coded('IMPORT_NOT_EDITABLE'))).toBe(
      'Esta importação já não pode ser mapeada. Carrega o ficheiro outra vez.',
    )
    expect(confirmError(coded('IMPORT_NOT_MAPPED'), 'X')).toBe(
      'Ainda falta mapear as colunas antes de importar.',
    )
    expect(confirmError(coded('IMPORT_EXPIRED'), 'X')).toBe(
      'Esta importação expirou: nada foi importado. Carrega o ficheiro outra vez.',
    )
    expect(confirmError(coded('IMPORT_NOT_EDITABLE'), 'X')).toBe(
      'Esta importação já não pode ser confirmada: mudou noutro separador.',
    )
    expect(confirmError(coded('ACCOUNT_ARCHIVED', 422), 'Conta à ordem')).toBe(
      'A conta Conta à ordem está arquivada. Reativa-a nas Contas para importares.',
    )
    expect(rowActionError(coded('IMPORT_EXPIRED'))).toBe(
      'Esta importação expirou. Carrega o ficheiro outra vez.',
    )
    expect(rowActionError(coded('IMPORT_NOT_EDITABLE'))).toBe(
      'Esta importação já não está em revisão.',
    )
    expect(rowActionError(api({ status: 422 }))).toBe('Não é possível fazer isso a esta linha.')
    expect(rowActionError(coded('CSRF_INVALID', 403))).toBe(SESSION_EXPIRED)
    expect(rowActionError(new Error('x'))).toBe(
      'Não foi possível guardar a alteração. Tenta de novo.',
    )
  })
})

describe('discardError', () => {
  test('says why the import could not be discarded', () => {
    expect(discardError(api({ status: 409, code: 'IMPORT_ALREADY_CONFIRMED' }))).toBe(
      'Esta importação já foi confirmada e as transações estão na conta. Já não pode ser descartada.',
    )
    expect(discardError(api({ status: 404 }))).toBe('Esta importação já não existe.')
    expect(discardError(api({ status: 403, code: 'CSRF_INVALID' }))).toBe(SESSION_EXPIRED)
    expect(discardError(api({ status: 500 }))).toBe(
      'Não foi possível descartar a importação. Tenta de novo.',
    )
    expect(discardError(new Error('x'))).toBe(
      'Não foi possível descartar a importação. Tenta de novo.',
    )
  })
})
