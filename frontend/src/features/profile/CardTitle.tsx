import type { ReactNode } from 'react'

/** O título e a linha por baixo de cada cartão do Perfil e das Definições. */
export function CardTitle({ title, description }: { title: string; description: ReactNode }) {
  return (
    <div>
      <h2 className="font-heading text-lg font-semibold">{title}</h2>
      <p className="text-[0.8125rem] text-muted-foreground">{description}</p>
    </div>
  )
}
