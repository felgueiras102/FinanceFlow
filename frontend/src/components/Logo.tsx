import { cn } from '@/lib/utils'

type Props = { size?: 'default' | 'sm'; className?: string }

export function Logo({ size = 'default', className }: Props) {
  const small = size === 'sm'
  return (
    <div
      className={cn(
        'flex items-center font-heading font-semibold',
        small ? 'gap-2 text-lg' : 'gap-3 text-2xl',
        className,
      )}
    >
      {/* data-logo: o texto de um logótipo não tem mínimo de contraste (WCAG 1.4.3) */}
      <span
        aria-hidden="true"
        data-logo
        className={cn(
          'grid shrink-0 place-items-center rounded-lg bg-acento font-sans font-bold text-white',
          small ? 'size-8 text-sm' : 'size-10 text-base',
        )}
      >
        ff
      </span>
      {/* com o menu recolhido, fica só o símbolo */}
      <span className="group-data-[collapsible=icon]:sr-only">FinanceFlow</span>
    </div>
  )
}
