import { Search } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/states'
import { Button } from '@/components/ui/button'

/**
 * Um endereço que não existe, dentro do layout: o menu continua à mão (Figma "Página não
 * encontrada"). Serve também para um recurso a que a API responde 404: pelo isolamento entre
 * utilizadores, "não existe" e "é de outra pessoa" são o mesmo.
 */
export function NotFoundPage() {
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold">Página não encontrada</h1>
      <div className="rounded-xl bg-card px-4 ring-1 ring-foreground/10">
        <EmptyState
          icon={Search}
          title="Esta página não existe"
          description="O endereço pode estar errado, ou o que procuras já não está aqui."
          action={
            <Button variant="outline" asChild>
              <Link to="/">Voltar ao painel</Link>
            </Button>
          }
        />
      </div>
    </section>
  )
}
