import { useEffect } from 'react'
import { TriangleAlert } from 'lucide-react'
import { isRouteErrorResponse, useRouteError } from 'react-router'
import { EmptyState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { NotFoundPage } from './NotFoundPage'

type Props = {
  /** Sem o layout à volta (falhou o próprio layout): ocupa o ecrã todo. */
  fullPage?: boolean
}

/**
 * Um erro de JavaScript numa página. Dentro do layout aparece no lugar dela, e o menu continua a
 * funcionar. Nunca mostra a mensagem do erro: pode ter detalhes internos e não ajuda ninguém.
 */
export function RouteError({ fullPage = false }: Props) {
  const error = useRouteError()

  useEffect(() => {
    console.error(error)
  }, [error])

  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />

  return (
    <section
      role="alert"
      className={cn(fullPage && 'mx-auto flex min-h-svh max-w-lg items-center p-6')}
    >
      <div className="w-full rounded-xl bg-card px-4 ring-1 ring-foreground/10">
        <EmptyState
          icon={TriangleAlert}
          title="Alguma coisa correu mal"
          description="Os teus dados estão guardados. Tenta recarregar a página."
          action={<Button onClick={() => window.location.reload()}>Recarregar</Button>}
        />
      </div>
    </section>
  )
}
