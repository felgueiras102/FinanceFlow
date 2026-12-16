import type { ComponentProps } from 'react'
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

type Props<T extends FieldValues> = Omit<ComponentProps<typeof Input>, 'form' | 'name'> & {
  form: UseFormReturn<T>
  name: Path<T>
  label: string
  help?: string
}

/** Campo de texto ligado ao formulário, com a label e a mensagem (ajuda ou erro) associadas ao input. */
export function TextField<T extends FieldValues>({ form, name, label, help, ...props }: Props<T>) {
  const { error } = form.getFieldState(name, form.formState)
  const messageId = `${name}-message`

  return (
    <Field data-invalid={!!error} className="gap-1.5">
      <FieldLabel htmlFor={name} className="text-xs text-muted-foreground">
        {label}
      </FieldLabel>
      <Input
        id={name}
        aria-invalid={!!error}
        aria-describedby={error || help ? messageId : undefined}
        {...props}
        {...form.register(name)}
      />
      {error ? (
        <FieldError id={messageId} errors={[error]} className="text-xs" />
      ) : (
        help && (
          <FieldDescription id={messageId} className="text-xs">
            {help}
          </FieldDescription>
        )
      )}
    </Field>
  )
}
