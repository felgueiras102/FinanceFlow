import { Check } from 'lucide-react'
import { Link } from 'react-router'
import { Indicator } from '@/components/Indicator'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Notice } from '@/features/auth/Notice'
import type { ImportBatch } from './types'

type Props = { batch: ImportBatch; accountName: string }

const transactions = (n: number) =>
  n === 1 ? '1 transação importada' : `${n} transações importadas`

/** O porquê das linhas que ficaram de fora: "3 duplicadas · 1 com erro". */
function leftOutCaption({ duplicate, skipped, invalid }: ImportBatch['summary']) {
  const parts = [
    duplicate > 0 && `${duplicate} ${duplicate === 1 ? 'duplicada' : 'duplicadas'}`,
    skipped > 0 && `${skipped} por escolha tua`,
    invalid > 0 && `${invalid} com erro`,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'nenhuma ficou de fora'
}

/** Figma "Importação concluída": quantas entraram e quantas ficaram de fora. */
export function DoneStep({ batch, accountName }: Props) {
  const { summary } = batch
  const left = Math.max(0, summary.total - summary.imported)
  return (
    <div className="space-y-4">
      <Card className="items-center gap-0 px-6 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Check aria-hidden="true" className="size-5" />
        </span>
        <h2 className="mt-4 font-heading text-xl font-semibold">
          {transactions(summary.imported)}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Já contam para os saldos, os orçamentos e os relatórios.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" asChild>
            <Link to="/imports/new">Importar outro ficheiro</Link>
          </Button>
          <Button asChild>
            <Link to={`/transactions?accountId=${batch.accountId}`}>Ver transações</Link>
          </Button>
        </div>
      </Card>
      <dl className="grid gap-4 sm:grid-cols-3">
        <Indicator
          label="Linhas no ficheiro"
          value={String(summary.total)}
          caption={batch.mapping?.hasHeader ? 'sem contar o cabeçalho' : undefined}
        />
        <Indicator
          label="Importadas"
          value={String(summary.imported)}
          caption={`em ${accountName}`}
        />
        <Indicator label="Ignoradas" value={String(left)} caption={leftOutCaption(summary)} />
      </dl>
      <Notice tone="info">
        Se carregares outra vez o mesmo ficheiro, todas as linhas aparecem como duplicadas.
      </Notice>
    </div>
  )
}
