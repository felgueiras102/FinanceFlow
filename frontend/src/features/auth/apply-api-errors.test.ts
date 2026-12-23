import { renderHook, waitFor } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import { expect, test } from 'vitest'
import { ApiError, type Problem } from '@/lib/api'
import { applyApiErrors } from './apply-api-errors'

const problem = (rest: Partial<Problem>) =>
  new ApiError({ title: 'Unprocessable Content', status: 422, ...rest })

/** As mensagens com que fica um formulário com `amount` e `date`. */
async function messages(error: unknown, fallback?: string) {
  const { result } = renderHook(() => {
    const form = useForm({ defaultValues: { amount: '', date: '' } })
    return { form, errors: form.formState.errors }
  })
  applyApiErrors(result.current.form, error, fallback)
  await waitFor(() => expect(Object.keys(result.current.errors)).not.toEqual([]))
  const { root, amount, date } = result.current.errors
  return { root: root?.message, amount: amount?.message, date: date?.message }
}

test.each([
  ['This value should not be blank.', 'Preenche este campo.'],
  ['This value is not a valid date.', 'Data inválida.'],
  [
    'This value is too long. It should have 255 characters or less.',
    'Demasiado longo: usa no máximo 255 caracteres.',
  ],
  ['This value should be between 1 and 365.', 'Escolhe um valor entre 1 e 365.'],
  ['Use a positive decimal such as "12.34".', 'Valor inválido. Usa um número maior do que zero.'],
  ['Something nobody translated.', 'Valor inválido.'],
])('the field message "%s" is shown as "%s"', async (english, portuguese) => {
  expect(await messages(problem({ errors: { amount: [english] } }))).toEqual({
    amount: portuguese,
  })
})

test('an error on a field the form does not have goes to the notice', async () => {
  expect(
    await messages(
      problem({
        errors: { currency: ['The currency cannot be changed.'], date: ['Nobody translated it.'] },
      }),
    ),
  ).toEqual({ root: 'A moeda não se pode mudar.', date: 'Valor inválido.' })
  // sem tradução, "Valor inválido." não dizia de quê
  expect(await messages(problem({ errors: { secret: ['Nope.'] } }), 'Não deu.')).toEqual({
    root: 'Não deu.',
  })
  expect(await messages(problem({ errors: {} }), 'Não deu.')).toEqual({ root: 'Não deu.' })
})

test.each([
  [{ detail: 'Account is archived.' }, 'Esta conta está arquivada. Escolhe outra.'],
  [{ detail: 'Anything.', code: 'ACCOUNT_ARCHIVED' }, 'Esta conta está arquivada. Escolhe outra.'],
  [
    { detail: 'Invalid CSRF token.', status: 403, code: 'CSRF_INVALID' },
    'A tua sessão expirou. Recarrega a página e tenta de novo.',
  ],
  [{ detail: 'Unexpected error.', status: 500 }, 'Não deu.'],
  [{ detail: undefined }, 'Não deu.'],
  // esta é escrita por nós, no lib/api
  [{ detail: 'Não foi possível contactar a API.', status: 0 }, 'Não foi possível contactar a API.'],
])('the notice never shows English: %j', async (rest, expected) => {
  expect(await messages(problem(rest), 'Não deu.')).toEqual({ root: expected })
})

test('an error that is not from the API shows the fallback', async () => {
  expect(await messages(new Error('boom'), 'Não deu.')).toEqual({ root: 'Não deu.' })
})

test('a date before the account opening goes to the date field', async () => {
  expect(await messages(problem({ code: 'DATE_BEFORE_ACCOUNT_OPENING' }))).toEqual({
    date: 'A data é anterior à abertura da conta. Escolhe uma data a partir desse dia.',
  })
})
