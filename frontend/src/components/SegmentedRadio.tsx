import { useId } from 'react'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { cn } from '@/lib/utils'

const SIZES = {
  default: {
    group: 'auto-cols-fr grid-flow-col gap-0 rounded-lg bg-muted p-1',
    option: 'rounded-md px-3 py-1.5 text-sm',
  },
  // O trilho do seletor de período (Figma): 36 px de altura, raio 10, opções de 13 px.
  sm: {
    group: 'inline-grid h-9 w-auto grid-flow-col gap-0 rounded-[10px] bg-muted p-[3px]',
    option:
      'flex items-center rounded-lg px-3 py-1.5 text-[13px] leading-none has-data-checked:font-semibold',
  },
} as const

type Props<T extends string> = {
  /** Nome do grupo, para leitores de ecrã. */
  label: string
  options: readonly { value: T; label: string }[]
  /** `null`: nenhuma opção marcada. */
  value: T | null
  onValueChange: (value: T) => void
  disabled?: boolean
  /** `sm`: a versão compacta, para cabeçalhos (seletor de período). */
  size?: keyof typeof SIZES
}

/** Opções com o aspeto de botões lado a lado. */
export function SegmentedRadio<T extends string>({
  label,
  options,
  value,
  onValueChange,
  disabled,
  size = 'default',
}: Props<T>) {
  const id = useId()
  return (
    <RadioGroup
      aria-label={label}
      value={value ?? ''}
      onValueChange={(next) => onValueChange(next as T)}
      disabled={disabled}
      className={SIZES[size].group}
    >
      {options.map((option) => (
        <label
          key={option.value}
          htmlFor={`${id}-${option.value}`}
          className={cn(
            'relative cursor-pointer text-center font-medium text-muted-foreground transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring has-disabled:cursor-not-allowed has-disabled:opacity-60 has-data-checked:bg-card has-data-checked:text-foreground has-data-checked:shadow-sm dark:has-data-checked:bg-accent',
            SIZES[size].option,
          )}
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
