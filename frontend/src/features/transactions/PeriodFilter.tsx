import { useState, type SyntheticEvent } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { periodLabel, periodPresets, type Period } from './period'

type Props = {
  value: Period
  onChange: (period: Period) => void
  locale: string
  today: string
}

export function PeriodFilter({ value, onChange, locale, today }: Props) {
  const [open, setOpen] = useState(false)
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
        <Button
          variant="outline"
          className="px-3 font-medium"
          aria-label={`Período: ${periodLabel(value, locale)}`}
        >
          <CalendarDays aria-hidden="true" className="text-muted-foreground" />
          {periodLabel(value, locale)}
          <ChevronDown aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="Período" className="gap-3 p-3">
        <div className="grid grid-cols-2 gap-2">
          {periodPresets(today).map(({ label, ...period }) => (
            <Button key={label} variant="outline" size="sm" onClick={() => choose(period)}>
              {label}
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
