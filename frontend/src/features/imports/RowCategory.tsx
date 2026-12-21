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
  // uma categoria arquivada (ou de outro tipo) não é importada: aparece como "Sem categoria";
  // enquanto as categorias carregam, fica vazio
  const selected = options.find((c) => c.id === row.categoryId)
  const label = selected?.name ?? (row.categoryId && categories.length === 0 ? '' : 'Sem categoria')
  return (
    // o "Sugerida" fica por baixo, para a coluna não alargar
    <div className="flex min-w-0 flex-col items-start gap-1">
      <Select
        value={row.categoryId ?? NONE}
        onValueChange={(value) => onChange(value === NONE ? null : value)}
        disabled={disabled}
      >
        <SelectTrigger
          size="sm"
          aria-label={`Categoria da linha ${row.rowNumber}`}
          title={label || undefined}
          className="w-40 max-w-full bg-card"
        >
          {/* O valor do Select é flex: um texto solto cortava-se a meio da letra ("Supermercadc").
              Dentro de um span com truncate, um nome longo acaba em reticências. */}
          <SelectValue>
            <span className="min-w-0 truncate">{label}</span>
          </SelectValue>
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
