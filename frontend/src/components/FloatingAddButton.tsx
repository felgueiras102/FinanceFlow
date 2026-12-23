import type { ComponentProps } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

type Props = Omit<ComponentProps<typeof Button>, 'children' | 'className'> & { label: string }

/** O "+" no canto, em telemóvel (Figma "Botão flutuante"). A página precisa de espaço em baixo. */
export function FloatingAddButton({ label, ...props }: Props) {
  return (
    <Button
      aria-label={label}
      className="fixed right-4.5 bottom-4.5 z-10 size-14 rounded-[18px] p-0 shadow-lg"
      {...props}
    >
      <Plus aria-hidden="true" className="size-6" />
    </Button>
  )
}
