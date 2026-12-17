import { useState, type SyntheticEvent } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { periodLabel, periodPresets, type Period, type PeriodPreset } from './period'

type Props = {
  value: Period
  onChange: (period: Period) => void
  locale: string
  today: string
  /** Por omissão: este mês, mês passado, este ano e todo o período. */
  presets?: PeriodPreset[]
}

export function PeriodFilter({ value, onChange, locale, today, presets }: Props) {
  const [open, setOpen] = useState(false)
  const options = presets ?? periodPresets(today)
  const label =
    options.find((p) => p.named && p.from === value.from && p.to === value.to)?.label ??
    periodLabel(value, locale)
  const choose = ({ from, to }: Period) => {
    onChange({ from, to })
    setOpen(false)
  }

  function onSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const [from, to] = [String(data.get('from')), String(data.get('to'))]
    // por ordem trocada, as datas não dariam nenhum resultado
    choose(from && to && from > to ? { from: to, to: from } : { from, to })
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="px-3 font-medium" aria-label={`Período: ${label}`}>
          <CalendarDays aria-hidden="true" className="text-muted-foreground" />
          {label}
          <ChevronDown aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="Período" className="gap-3 p-3">
        <div className="grid grid-cols-2 gap-2">
          {options.map(({ label: name, from, to }) => (
            <Button key={name} variant="outline" size="sm" onClick={() => choose({ from, to })}>
              {name}
            </Button>
          ))}
        </div>
        <form onSubmit={onSubmit} className="grid grid-cols-2 gap-2">
          {(['from', 'to'] as const).map((field) => (
            <div key={field} className="space-y-1.5">
              <Label htmlFor={`period-${field}`} className="text-xs text-muted-foreground">
                {field === 'from' ? 'De' : 'Até'}
              </Label>
              <Input
                id={`period-${field}`}
                name={field}
                type="date"
                max="9999-12-31"
                defaultValue={value[field]}
                className="px-2"
              />
            </div>
          ))}
          <Button type="submit" className="col-span-2">
            Aplicar
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}
