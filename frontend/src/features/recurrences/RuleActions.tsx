import { useRef, useState } from 'react'
import { EllipsisVertical } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { usePauseRule, useResumeRule } from './api'
import { RuleConfirmDialog } from './RuleConfirmDialog'
import type { RecurrenceRule } from './types'

export const RESUME_HINT = 'As ocorrências do período em pausa não são criadas.'

type Props = {
  rule: RecurrenceRule
  /** Abre o formulário de edição; recebe o botão, para o foco voltar a ele. */
  onEdit: (opener: HTMLButtonElement) => void
  /** Em texto quando há largura para a tabela; senão, num menu. */
  variant: 'text' | 'menu'
}

/** Editar e Pausar (ou Retomar). Uma regra terminada já não muda. */
export function RuleActions({ rule, onEdit, variant }: Props) {
  const pause = usePauseRule()
  const resume = useResumeRule()
  // no menu, o foco volta ao botão das ações quando o diálogo fecha
  const trigger = useRef<HTMLButtonElement>(null)
  const name = rule.description || 'recorrência sem descrição'
  const busy =
    (pause.isPending && pause.variables === rule.id) ||
    (resume.isPending && resume.variables === rule.id)
  const [confirming, setConfirming] = useState<'pause' | 'resume' | null>(null)
  // o botão que abriu o diálogo; no menu, o das ações (o item já não existe)
  const opener = useRef<HTMLButtonElement | null>(null)

  if (rule.status === 'ENDED') return <span className="text-muted-foreground">—</span>

  const ask = (action: 'pause' | 'resume', button?: HTMLButtonElement) => {
    opener.current = button ?? trigger.current
    setConfirming(action)
  }
  const dialog = (
    <RuleConfirmDialog
      rule={rule}
      action={confirming}
      onOpenChange={(open) => !open && setConfirming(null)}
      onConfirm={() => (confirming === 'pause' ? pause : resume).mutate(rule.id)}
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        opener.current?.focus()
      }}
    />
  )

  if (variant === 'menu') {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button ref={trigger} variant="ghost" size="icon-sm" aria-label={`Ações de ${name}`}>
            <EllipsisVertical aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => trigger.current && onEdit(trigger.current)}>
            Editar
          </DropdownMenuItem>
          {rule.status === 'ACTIVE' ? (
            <DropdownMenuItem disabled={busy} onSelect={() => ask('pause')}>
              Pausar
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled={busy} onSelect={() => ask('resume')}>
              Retomar
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
        {dialog}
      </DropdownMenu>
    )
  }

  return (
    <div className="flex gap-3">
      <Button
        variant="link"
        size="sm"
        className="px-0 text-texto-destaque"
        aria-label={`Editar: ${name}`}
        onClick={(event) => onEdit(event.currentTarget)}
      >
        Editar
      </Button>
      {rule.status === 'ACTIVE' ? (
        <Button
          variant="link"
          size="sm"
          className="px-0 font-normal text-muted-foreground"
          aria-label={`Pausar: ${name}`}
          disabled={busy}
          onClick={(event) => ask('pause', event.currentTarget)}
        >
          Pausar
        </Button>
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="link"
              size="sm"
              className="px-0 font-normal text-muted-foreground"
              aria-label={`Retomar: ${name}`}
              disabled={busy}
              onClick={(event) => ask('resume', event.currentTarget)}
            >
              Retomar
            </Button>
          </TooltipTrigger>
          <TooltipContent>{RESUME_HINT}</TooltipContent>
        </Tooltip>
      )}
      {dialog}
    </div>
  )
}
