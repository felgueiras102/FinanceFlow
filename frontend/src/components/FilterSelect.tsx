import type { ReactNode } from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

// O Radix não aceita um item com o valor vazio.
const ALL = 'all'

type FilterSelectProps = {
  label: string
  all: string
  value?: string
  /** Nome da opção escolhida. */
  selected?: string
  onChange: (value?: string) => void
  children: ReactNode
}

/** "Conta: todas" — um filtro de lista, com a opção de não filtrar. */
export function FilterSelect({
  label,
  all,
  value,
  selected,
  onChange,
  children,
}: FilterSelectProps) {
  return (
    <Select
      value={value ?? ALL}
      onValueChange={(next) => onChange(next === ALL ? undefined : next)}
    >
      <SelectTrigger
        aria-label={`${label}: ${selected ?? all}`}
        className="font-medium md:max-w-60"
      >
        <SelectValue>
          {label}: {selected ?? all}
        </SelectValue>
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value={ALL}>{all[0].toUpperCase() + all.slice(1)}</SelectItem>
        {children}
      </SelectContent>
    </Select>
  )
}
