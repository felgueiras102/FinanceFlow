import { Flag, List, Target, Wallet, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

const NEXT_STEPS: { to: string; icon: LucideIcon; title: string; text: string }[] = [
  {
    to: '/transactions',
    icon: List,
    title: 'Regista transações',
    text: 'À mão ou por importação do extrato do banco.',
  },
  {
    to: '/budgets',
    icon: Target,
    title: 'Define orçamentos',
    text: 'Um limite por mês para cada categoria.',
  },
  {
    to: '/goals',
    icon: Flag,
    title: 'Cria objetivos',
    text: 'Reserva dinheiro para o que queres fazer.',
  },
]

/** O painel de quem ainda não tem contas (Figma "Painel de conta nova"). */
export function NewUserState() {
  return (
    <div className="space-y-4">
      <Card className="items-center gap-0 px-6 py-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Wallet aria-hidden="true" className="size-5" />
        </span>
        <h2 className="mt-4 font-heading text-xl font-semibold">Começa por criar uma conta</h2>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          Uma conta é o sítio onde tens dinheiro: no banco, na carteira ou num cartão. Depois
          registas o que entra e o que sai.
        </p>
        <Button asChild className="mt-5">
          {/* abre logo o diálogo de nova conta */}
          <Link to="/accounts?new=1">Criar conta</Link>
        </Button>
      </Card>
      <ul aria-label="Próximos passos" className="grid gap-4 md:grid-cols-3">
        {NEXT_STEPS.map(({ to, icon: Icon, title, text }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex h-full flex-col gap-3 rounded-xl bg-card px-5 py-5 text-card-foreground ring-1 ring-foreground/10 outline-none hover:bg-muted/30 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="self-start rounded-lg bg-accent p-2 text-accent-foreground">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <span>
                <span className="block text-sm font-semibold">{title}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
