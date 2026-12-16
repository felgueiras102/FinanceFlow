import { useId } from 'react'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'

type Props<T extends string> = {
  /** Nome do grupo, para leitores de ecrã. */
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onValueChange: (value: T) => void
  disabled?: boolean
}

/** Opções com o aspeto de botões lado a lado. */
export function SegmentedRadio<T extends string>({
  label,
  options,
  value,
  onValueChange,
  disabled,
}: Props<T>) {
  const id = useId()
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      disabled={disabled}
      className="auto-cols-fr grid-flow-col gap-0 rounded-lg bg-muted p-1"
    >
      {options.map((option) => (
        <label
          key={option.value}
          htmlFor={`${id}-${option.value}`}
          className="relative cursor-pointer rounded-md px-3 py-1.5 text-center text-sm font-medium text-muted-foreground transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring has-disabled:cursor-not-allowed has-disabled:opacity-60 has-data-checked:bg-card has-data-checked:text-foreground has-data-checked:shadow-sm dark:has-data-checked:bg-accent"
        >
          <RadioGroupItem
            id={`${id}-${option.value}`}
            value={option.value}
            className="sr-only absolute"
          />
          {option.label}
        </label>
      ))}
    </RadioGroup>
  )
}
