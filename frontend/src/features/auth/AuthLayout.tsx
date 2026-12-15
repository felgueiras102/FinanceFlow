import type { ReactNode } from 'react'

const DEMO_BARS = [22, 30, 26, 38, 33, 46, 54]

function Logo() {
  return (
    <div className="flex items-center gap-3 font-heading text-2xl font-semibold">
      <span
        aria-hidden="true"
        className="grid size-10 place-items-center rounded-lg bg-acento text-base text-white"
      >
        ff
      </span>
      FinanceFlow
    </div>
  )
}

function BrandPanel() {
  return (
    <aside className="hidden flex-col justify-between bg-fundo-inverso p-16 text-white lg:flex">
      <Logo />
      <div className="space-y-6">
        <p className="font-heading text-5xl leading-[1.2] font-semibold">
          O teu dinheiro,
          <br />
          conta a conta.
        </p>
        <p className="leading-6 text-white/75">
          Contas, orçamentos e recorrências num só sítio. Importa o extrato do banco e vê para onde
          vai cada euro.
        </p>
        {/* Ilustração: os valores são fictícios. */}
        <div aria-hidden="true" className="space-y-4 rounded-xl bg-white/8 p-5">
          <div className="flex justify-between text-xs text-white/75">
            <span>Saldo total</span>
            <span className="font-semibold text-acento-claro">+ 4,2 %</span>
          </div>
          <p className="font-heading text-4xl font-semibold tabular-nums">12 480,35 €</p>
          <div className="flex items-end gap-2">
            {DEMO_BARS.map((height) => (
              <div
                key={height}
                style={{ height }}
                className="w-9 rounded-sm bg-white/20 last:bg-acento-claro"
              />
            ))}
          </div>
        </div>
        <p className="pt-2 text-xs text-white/60">
          Dados de demonstração · sem ligação a bancos reais
        </p>
      </div>
    </aside>
  )
}

type Props = { title: string; description?: ReactNode; children?: ReactNode }

/** Moldura comum às páginas de autenticação, que ficam fora do AppLayout. */
export function AuthLayout({ title, description, children }: Props) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[43fr_57fr]">
      <BrandPanel />
      <main className="flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-100 space-y-5">
          <div className="pb-4 lg:hidden">
            <Logo />
          </div>
          <div className="space-y-2">
            <h1 className="text-[2rem] leading-tight font-semibold">{title}</h1>
            {description && <p className="wrap-anywhere text-muted-foreground">{description}</p>}
          </div>
          {children}
        </div>
      </main>
    </div>
  )
}
