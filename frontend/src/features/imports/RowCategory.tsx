import { DotBadge } from '@/components/DotBadge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CategoryOptions } from '@/features/categories/CategoryOptions'
import type { Category } from '@/features/categories/tree'
import type { ImportRow } from './types'

// O Radix não aceita um item com o valor vazio.
const NONE = 'none'

type Props = {
  row: ImportRow
  categories: Category[]
  onChange: (categoryId: string | null) => void
  disabled?: boolean
}

/**
 * A categoria de uma linha (#89): vem sugerida pelo histórico da própria pessoa e pode mudar-se
 * antes de importar. "Sugerida" desaparece quando a pessoa escolhe.
 */
export function RowCategory({ row, categories, onChange, disabled }: Props) {
  if (row.status === 'INVALID' || row.amount === null) {
    return <span className="text-muted-foreground">—</span>
  }
  // um reembolso é um rendimento: não leva uma categoria de despesa
  const kind = row.amount.startsWith('-') ? 'EXPENSE' : 'INCOME'
  const options = categories.filter((c) => c.kind === kind && !c.archived)
  return (
    // o "Sugerida" fica por baixo, para a coluna não alargar
    <div className="flex flex-col items-start gap-1">
      <Select
        value={row.categoryId ?? NONE}
        onValueChange={(value) => onChange(value === NONE ? null : value)}
        disabled={disabled}
      >
        <SelectTrigger
          size="sm"
          aria-label={`Categoria da linha ${row.rowNumber}`}
          className="w-36 bg-card"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value={NONE}>Sem categoria</SelectItem>
          <CategoryOptions categories={options} />
        </SelectContent>
      </Select>
      {row.categorySuggested && row.categoryId && <DotBadge tone="info">Sugerida</DotBadge>}
    </div>
  )
}
