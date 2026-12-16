import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Account } from '@/features/accounts/types'
import { CategoryOptions } from '@/features/categories/CategoryOptions'
import type { Category } from '@/features/categories/tree'
import { PeriodFilter } from './PeriodFilter'
import { TRANSACTION_TYPE_LABEL, TRANSACTION_TYPES, type TransactionFilters } from './types'

// O Radix não aceita um item com o valor vazio.
const ALL = 'all'

type Props = {
  filters: TransactionFilters
  update: (patch: Partial<TransactionFilters>, options?: { replace: boolean }) => void
  accounts: Account[]
  categories: Category[]
  locale: string
  today: string
  isMobile: boolean
}

export function TransactionFiltersBar({
  filters,
  update,
  accounts,
  categories,
  locale,
  today,
  isMobile,
}: Props) {
  const selects = (
    <>
      <FilterSelect
        label="Conta"
        all="todas"
        value={filters.accountId}
        selected={accounts.find((a) => a.id === filters.accountId)?.name}
        onChange={(accountId) => update({ accountId })}
      >
        {accounts.map((a) => (
          <SelectItem key={a.id} value={a.id}>
            {a.archived ? `${a.name} (arquivada)` : a.name}
          </SelectItem>
        ))}
      </FilterSelect>
      <FilterSelect
        label="Categoria"
        all="todas"
        value={filters.categoryId}
        selected={categories.find((c) => c.id === filters.categoryId)?.name}
        onChange={(categoryId) => update({ categoryId })}
      >
        <CategoryOptions categories={categories} />
      </FilterSelect>
      <FilterSelect
        label="Tipo"
        all="todos"
        value={filters.type}
        selected={filters.type && TRANSACTION_TYPE_LABEL[filters.type]}
        onChange={(type) => update({ type: TRANSACTION_TYPES.find((t) => t === type) })}
      >
        {TRANSACTION_TYPES.map((type) => (
          <SelectItem key={type} value={type}>
            {TRANSACTION_TYPE_LABEL[type]}
          </SelectItem>
        ))}
      </FilterSelect>
    </>
  )
  const period = (
    <PeriodFilter
      value={filters}
      onChange={({ from, to }) => update({ from, to })}
      locale={locale}
      today={today}
    />
  )
  const search = (
    <SearchBox value={filters.q ?? ''} onChange={(q) => update({ q }, { replace: true })} />
  )

  if (!isMobile) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {search}
        {selects}
        {period}
      </div>
    )
  }

  const active = [filters.accountId, filters.categoryId, filters.type].filter(Boolean).length
  return (
    <Collapsible className="space-y-2">
      {search}
      <div className="flex flex-wrap gap-2">
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="px-3 font-medium">
            <SlidersHorizontal aria-hidden="true" className="text-muted-foreground" />
            {active > 0 ? `Filtros · ${active}` : 'Filtros'}
            <ChevronDown aria-hidden="true" className="text-muted-foreground" />
          </Button>
        </CollapsibleTrigger>
        {period}
      </div>
      <CollapsibleContent className="flex flex-col gap-2 *:w-full">{selects}</CollapsibleContent>
    </Collapsible>
  )
}

type FilterSelectProps = {
  label: string
  all: string
  value?: string
  /** Nome da opção escolhida. */
  selected?: string
  onChange: (value?: string) => void
  children: ReactNode
}

function FilterSelect({ label, all, value, selected, onChange, children }: FilterSelectProps) {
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

function SearchBox({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [text, setText] = useState(value)
  const [sent, setSent] = useState(value)
  const [seen, setSeen] = useState(value)

  // O endereço mudou sem ser por esta caixa (ex.: "Limpar filtros" ou voltar atrás).
  if (value !== seen) {
    setSeen(value)
    if (value !== sent) {
      setSent(value)
      setText(value)
    }
  }

  // Espera que se pare de escrever, para não fazer um pedido por tecla.
  useEffect(() => {
    const q = text.trim()
    if (q === value) return
    const timer = setTimeout(() => {
      setSent(q)
      onChange(q)
    }, 300)
    return () => clearTimeout(timer)
  }, [text, value, onChange])

  return (
    <div className="relative w-full xl:w-72">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-suave"
      />
      <Input
        type="search"
        aria-label="Pesquisar descrição"
        placeholder="Pesquisar descrição"
        maxLength={100}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="pl-9"
      />
    </div>
  )
}
