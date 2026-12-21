import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'
import { ApiError } from '@/lib/api'

type Options<T extends FieldValues> = {
  /** O campo de data do formulário, para os erros de data da API. Por omissão, `date`. */
  dateField?: Path<T>
}

export function applyApiErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  error: unknown,
  fallback = 'Ocorreu um erro. Tenta novamente.',
  { dateField = 'date' as Path<T> }: Options<T> = {},
) {
  if (error instanceof ApiError && error.problem.code === 'DATE_BEFORE_ACCOUNT_OPENING') {
    form.setError(dateField, {
      message: 'A data é anterior à abertura da conta. Escolhe uma data a partir desse dia.',
    })
    return
  }
  if (error instanceof ApiError && error.problem.errors) {
    for (const [field, messages] of Object.entries(error.problem.errors)) {
      form.setError(field as Path<T>, { message: messages[0] })
    }
    return
  }
  form.setError('root', {
    message: error instanceof ApiError && error.problem.detail ? error.problem.detail : fallback,
  })
}
