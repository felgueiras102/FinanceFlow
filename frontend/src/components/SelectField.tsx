import type { ReactNode } from 'react'
import { Controller, type FieldValues, type Path, type UseFormReturn } from 'react-hook-form'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

// O Radix não aceita um item com o valor vazio.
const EMPTY = 'none'

type Props<T extends FieldValues> = {
  form: UseFormReturn<T>
  name: Path<T>
  label: string
  help?: string
  placeholder?: string
  /** Texto da opção que deixa o campo vazio. Sem ele, o campo é de escolha obrigatória. */
  emptyOption?: string
  disabled?: boolean
  /** Chamado depois de o valor mudar, para acertar outros campos. */
  onValueChange?: (value: string) => void
  /** SelectItem, ou um componente que os devolva. */
  children: ReactNode
}

/** Lista de opções ligada ao formulário, com a label e a mensagem (ajuda ou erro) associadas. */
export function SelectField<T extends FieldValues>({
  form,
  name,
  label,
  help,
  placeholder,
  emptyOption,
  disabled,
  onValueChange,
  children,
}: Props<T>) {
  const messageId = `${name}-message`

  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field: { ref, value, onChange, onBlur }, fieldState: { error } }) => (
        <Field data-invalid={!!error} className="gap-1.5">
          <FieldLabel htmlFor={name} className="text-xs text-muted-foreground">
            {label}
          </FieldLabel>
          <Select
            value={emptyOption && !value ? EMPTY : value}
            onValueChange={(next) => {
              const value = next === EMPTY ? '' : next
              onChange(value)
              onValueChange?.(value)
            }}
            disabled={disabled}
          >
            <SelectTrigger
              id={name}
              ref={ref}
              onBlur={onBlur}
              aria-invalid={!!error}
              aria-describedby={error || help ? messageId : undefined}
            >
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent position="popper">
              {emptyOption && <SelectItem value={EMPTY}>{emptyOption}</SelectItem>}
              {children}
            </SelectContent>
          </Select>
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
      )}
    />
  )
}
