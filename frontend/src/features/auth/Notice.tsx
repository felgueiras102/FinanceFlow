import type { ReactNode } from 'react'
import { CheckIcon, InfoIcon, TriangleAlertIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

const TONES = {
  error: { icon: TriangleAlertIcon, className: 'bg-erro-fundo text-erro-texto', role: 'alert' },
  info: { icon: InfoIcon, className: 'bg-info-fundo text-info-texto', role: undefined },
  success: { icon: CheckIcon, className: 'bg-sucesso-fundo text-sucesso-texto', role: 'status' },
  warning: {
    icon: TriangleAlertIcon,
    className: 'bg-aviso-fundo text-aviso-texto [&>svg]:text-aviso',
    role: 'status',
  },
} as const

type Props = { tone: keyof typeof TONES; title?: string; children: ReactNode }

export function Notice({ tone, title, children }: Props) {
  const { icon: Icon, className, role } = TONES[tone]
  return (
    <div role={role} className={cn('flex gap-3 rounded-lg px-4 py-3 text-[0.8125rem]', className)}>
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        <p>{children}</p>
      </div>
    </div>
  )
}
