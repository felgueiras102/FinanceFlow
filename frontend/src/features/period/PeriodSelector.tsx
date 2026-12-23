import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { SegmentedRadio } from '@/components/SegmentedRadio'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { currentPeriod, periodTitle, shiftPeriod, unitOf, type Period, type Unit } from './period'

const UNITS = [
  { value: 'month', label: 'Mês' },
  { value: 'quarter', label: 'Trimestre' },
  { value: 'year', label: 'Ano' },
] as const satisfies readonly { value: Unit; label: string }[]

type Props = {
  value: Period
  onChange: (period: Period) => void
  locale: string
  /** YYYY-MM-DD no fuso do utilizador: trocar de unidade vai para o mês, trimestre ou ano de hoje. */
  today: string
  /** Só o botão, com o nome curto; a unidade escolhe-se lá dentro (telemóvel e tablet). */
  compact?: boolean
}

/**
 * Mês, Trimestre ou Ano, e qual (Figma "Seletor de período"). Com datas escritas à mão no
 * endereço, nenhuma unidade fica marcada e o botão mostra as datas.
 */
export function PeriodSelector({ value, onChange, locale, today, compact = false }: Props) {
  const unit = unitOf(value)
  const title = periodTitle(value, locale)
  // "Março" em vez de "Março 2026", quando o ano é o de hoje
  const year = ` ${today.slice(0, 4)}`
  const shortTitle = unit && title.endsWith(year) ? title.slice(0, -year.length) : title
  const units = (
    <SegmentedRadio
      label="Período"
      size="sm"
      options={UNITS}
      value={unit}
      onValueChange={(next) => onChange(currentPeriod(next, today))}
    />
  )

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!compact && units}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="px-3 font-medium" aria-label={`Período: ${title}`}>
            <CalendarDays aria-hidden="true" className="text-muted-foreground" />
            {compact ? shortTitle : title}
            <ChevronDown aria-hidden="true" className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label="Escolher período" className="w-64 p-3">
          {compact && units}
          {unit ? (
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Período anterior"
                onClick={() => onChange(shiftPeriod(unit, value, -1))}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <span aria-live="polite" className="text-sm font-medium">
                {title}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Período seguinte"
                onClick={() => onChange(shiftPeriod(unit, value, 1))}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Escolhe Mês, Trimestre ou Ano para andar entre períodos.
            </p>
          )}
        </PopoverContent>
      </Popover>
    </div>
  )
}
