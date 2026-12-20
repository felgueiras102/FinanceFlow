import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { EmptyState, ErrorState, RefreshError, TableSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useReturnFocus } from '@/lib/use-return-focus'
import { useCategories } from './api'
import { CategoryFormDialog } from './CategoryFormDialog'
import { CategoryIcon } from './CategoryIcon'
import { CategoryRow } from './CategoryRow'
import { buildTree, type Category, type CategoryKind, type CategoryNode } from './tree'

const TABS = [
  { kind: 'EXPENSE', label: 'Despesas' },
  { kind: 'INCOME', label: 'Rendimentos' },
] as const

/** O cartão "Categorias" das Definições (Figma "Definições"). */
export function CategoryManager() {
  const [kind, setKind] = useState<CategoryKind>('EXPENSE')
  const [showArchived, setShowArchived] = useState(false)
  const [creating, setCreating] = useState(false)
  const { opener, onCloseAutoFocus } = useReturnFocus<HTMLButtonElement>()
  // Pede sempre as arquivadas: os formulários precisam de saber que subcategorias existem.
  const { data: all, isError, isFetching, refetch } = useCategories(true)

  function content() {
    if (!all) {
      return isError && !isFetching ? (
        <ErrorState what="as categorias" onRetry={() => void refetch()} />
      ) : (
        <TableSkeleton rows={8} />
      )
    }
    const visible = all.filter((c) => showArchived || !c.archived)
    return (
      <>
        <Tabs value={kind} onValueChange={(value) => setKind(value as CategoryKind)}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <TabsList className="group-data-horizontal/tabs:h-10">
              {TABS.map((tab) => (
                <TabsTrigger key={tab.kind} value={tab.kind} className="px-3 data-active:bg-card">
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={showArchived} onCheckedChange={setShowArchived} />
              Mostrar arquivadas
            </label>
          </div>
          {TABS.map((tab) => (
            <TabsContent key={tab.kind} value={tab.kind}>
              <CategoryTree
                nodes={buildTree(visible.filter((c) => c.kind === tab.kind))}
                all={all}
              />
            </TabsContent>
          ))}
        </Tabs>
        <Button ref={opener} variant="outline" className="w-full" onClick={() => setCreating(true)}>
          Nova categoria
        </Button>
        <CategoryFormDialog
          kind={kind}
          all={all}
          open={creating}
          onOpenChange={setCreating}
          onCloseAutoFocus={onCloseAutoFocus}
        />
      </>
    )
  }

  return (
    // "#categorias": o endereço antigo (/categories) leva diretamente aqui
    <Card
      id="categorias"
      aria-labelledby="categories-title"
      className="scroll-mt-6 gap-4 px-5 py-5"
    >
      <div>
        <h2 id="categories-title" className="font-heading text-lg font-semibold">
          Categorias
        </h2>
        <p className="text-xs text-muted-foreground">
          No máximo dois níveis. Ao arquivar, podes reatribuir as transações.
        </p>
      </div>
      {all && isError && !isFetching && <RefreshError onRetry={() => void refetch()} />}
      {content()}
    </Card>
  )
}

function CategoryTree({ nodes, all }: { nodes: CategoryNode[]; all: Category[] }) {
  if (nodes.length === 0) return <EmptyState title="Não tens categorias deste tipo" />
  return (
    <ul className="divide-y">
      {nodes.map((node) => (
        <li key={node.id}>
          {/* Sempre dentro do Collapsible: se a linha fosse recriada ao ganhar a primeira
              subcategoria, perdia-se o foco. */}
          <Collapsible defaultOpen>
            <CategoryRow category={node} all={all}>
              <CategoryIcon category={node} />
              {node.children.length === 0 ? (
                <span className="font-semibold wrap-anywhere">{node.name}</span>
              ) : (
                <CollapsibleTrigger className="group flex items-center gap-1.5 rounded-sm text-left font-semibold wrap-anywhere outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                  {node.name}
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=closed]:-rotate-90"
                  />
                </CollapsibleTrigger>
              )}
            </CategoryRow>
            {node.children.length > 0 && (
              <CollapsibleContent>
                <ul className="pb-2 pl-9.5">
                  {node.children.map((child) => (
                    <li key={child.id}>
                      <CategoryRow category={child} all={all}>
                        <span className="wrap-anywhere">{child.name}</span>
                      </CategoryRow>
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            )}
          </Collapsible>
        </li>
      ))}
    </ul>
  )
}
