import { Lock } from 'lucide-react'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

type Props = { id: string; label: string; value: string; help: string }

/** Valor que se mostra mas não se muda, com a razão por baixo. */
export function LockedField({ id, label, value, help }: Props) {
  return (
    <Field className="gap-1.5">
      <FieldLabel htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </FieldLabel>
      <div className="relative">
        <Input id={id} value={value} disabled aria-describedby={`${id}-message`} />
        <Lock
          aria-hidden="true"
          className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-texto-suave"
        />
      </div>
      <FieldDescription id={`${id}-message`} className="text-xs">
        {help}
      </FieldDescription>
    </Field>
  )
}
