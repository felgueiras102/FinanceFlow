import { useState } from 'react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { isMonth, monthLabel, shiftMonth } from './month'

type Props = { value: string; onChange: (month: string) => void; locale: string }

/** Botão "Março 2026" (como o do período nas Transações) com o mês anterior/seguinte e um campo de mês. */
export function MonthPicker({ value, onChange, locale }: Props) {
  const [open, setOpen] = useState(false)
  const label = monthLabel(value, locale)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="px-3 font-medium" aria-label={`Mês: ${label}`}>
          <CalendarDays aria-hidden="true" className="text-muted-foreground" />
          {label}
          <ChevronDown aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Mês" className="w-64 gap-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Mês anterior"
            onClick={() => onChange(shiftMonth(value, -1))}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span aria-live="polite" className="text-sm font-medium">
            {label}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Mês seguinte"
            onClick={() => onChange(shiftMonth(value, 1))}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="budget-month" className="text-xs text-muted-foreground">
            Ir para o mês
          </Label>
          <Input
            id="budget-month"
            type="month"
            value={value}
            // apagar o campo não muda o mês
            onChange={(event) => isMonth(event.target.value) && onChange(event.target.value)}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
