import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'
import { ApiError } from '@/lib/api'

export function applyApiErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  error: unknown,
  fallback = 'Ocorreu um erro. Tenta novamente.',
) {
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
