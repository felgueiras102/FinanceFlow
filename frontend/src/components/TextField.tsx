import type { ComponentProps } from 'react'
import type { FieldValues, Path, RegisterOptions, UseFormReturn } from 'react-hook-form'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type Props<T extends FieldValues> = Omit<ComponentProps<typeof Input>, 'form' | 'name'> & {
  form: UseFormReturn<T>
  name: Path<T>
  label: string
  help?: string
  /** Passadas ao form.register (ex.: valueAsNumber para a API receber números). */
  registerOptions?: RegisterOptions<T, Path<T>>
  /** Texto dentro do campo, à direita (ex.: "€" ou "meses"). */
  suffix?: string
}

/** Campo de texto ligado ao formulário, com a label e a mensagem (ajuda ou erro) associadas ao input. */
export function TextField<T extends FieldValues>({
  form,
  name,
  label,
  help,
  registerOptions,
  suffix,
  className,
  ...props
}: Props<T>) {
  const { error } = form.getFieldState(name, form.formState)
  const messageId = `${name}-message`

  const input = (
    <Input
      id={name}
      aria-invalid={!!error}
      aria-describedby={error || help ? messageId : undefined}
      className={cn(suffix && 'pr-12', className)}
      {...props}
      {...form.register(name, registerOptions)}
    />
  )

  return (
    <Field data-invalid={!!error} className="gap-1.5">
      <FieldLabel htmlFor={name} className="text-xs text-muted-foreground">
        {label}
      </FieldLabel>
      {suffix ? (
        <div className="relative">
          {input}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
          >
            {suffix}
          </span>
        </div>
      ) : (
        input
      )}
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
