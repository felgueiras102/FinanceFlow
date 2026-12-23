import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'
import { ApiError } from '@/lib/api'
import { translateMessage, translateProblem } from './api-messages'

type Options<T extends FieldValues> = {
  /** O campo de data do formulário, para os erros de data da API. Por omissão, `date`. */
  dateField?: Path<T>
}

/**
 * Mostra os erros da API no formulário, sempre em português: cada um no seu campo, e os outros
 * (ou os de campos que este formulário não tem) no aviso geral.
 */
export function applyApiErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  error: unknown,
  fallback = 'Ocorreu um erro. Tenta novamente.',
  { dateField = 'date' as Path<T> }: Options<T> = {},
) {
  if (!(error instanceof ApiError)) return form.setError('root', { message: fallback })
  const { problem } = error
  if (problem.code === 'DATE_BEFORE_ACCOUNT_OPENING') {
    form.setError(dateField, {
      message: 'A data é anterior à abertura da conta. Escolhe uma data a partir desse dia.',
    })
    return
  }

  const fields = Object.entries(problem.errors ?? {})
  if (fields.length === 0) {
    form.setError('root', { message: translateProblem(problem) ?? fallback })
    return
  }
  const known = form.getValues()
  const elsewhere = new Set<string>()
  for (const [field, [message = '']] of fields) {
    const text = translateMessage(message)
    if (Object.hasOwn(known, field)) {
      form.setError(field as Path<T>, { message: text ?? 'Valor inválido.' })
    } else {
      // "Valor inválido." sem um campo ao lado não dizia de quê
      elsewhere.add(text ?? fallback)
    }
  }
  if (elsewhere.size > 0) form.setError('root', { message: [...elsewhere].join(' ') })
}
