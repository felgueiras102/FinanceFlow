import { useRef, useState } from 'react'
import {
  CreditCard,
  EllipsisVertical,
  Landmark,
  PiggyBank,
  Coins,
  type LucideIcon,
} from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Notice } from '@/features/auth/Notice'
import { money, monthName } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AccountFormDialog } from './AccountFormDialog'
import { useArchiveAccount, useUnarchiveAccount } from './api'
import { CreditUsage } from './CreditUsage'
import { accountActivity, accountSubtitle } from './describe'
import { ACCOUNT_TYPE_LABEL, type Account, type AccountType } from './types'

const ICONS: Record<AccountType, LucideIcon> = {
  CHECKING: Landmark,
  SAVINGS: PiggyBank,
  CASH: Coins,
  CREDIT_CARD: CreditCard,
}

/**
 * "Atualizado hoje · 86 movimentos", e nas arquivadas "214 movimentos · arquivada em janeiro de
 * 2026".
 */
function details(account: Account, today: string, locale: string) {
  const { transactionCount, archived, archivedAt } = account
  if (!archived) return accountActivity(account, today, locale)
  const count = `${transactionCount} ${transactionCount === 1 ? 'movimento' : 'movimentos'}`
  if (!archivedAt) return count
  const month = monthName(archivedAt.slice(0, 10), locale, 'long')
  return `${count} · arquivada em ${month} de ${archivedAt.slice(0, 4)}`
}

type Props = {
  account: Account
  locale: string
  /** YYYY-MM-DD no fuso do utilizador, para "Atualizado hoje". */
  today: string
}

export function AccountCard({ account, locale, today }: Props) {
  const [openDialog, setOpenDialog] = useState<'edit' | 'archive' | null>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const archive = useArchiveAccount()
  const unarchive = useUnarchiveAccount()
  const Icon = ICONS[account.type]
  const subtitle = accountSubtitle(account)
  const closeDialog = (open: boolean) => !open && setOpenDialog(null)
  // O diálogo abre a partir de um item do menu, que já não existe quando ele fecha.
  const focusMenuButton = (event: Event) => {
    event.preventDefault()
    menuButton.current?.focus()
  }

  return (
    <Card className={cn('h-full px-4', account.archived && 'bg-card/60 text-muted-foreground')}>
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            'rounded-lg p-2',
            account.archived ? 'bg-muted' : 'bg-accent text-accent-foreground',
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-sm font-semibold wrap-anywhere">{account.name}</h2>
          <p className="text-xs text-muted-foreground">
            {/* o tipo continua a ser dito, mesmo quando a linha mostra o banco */}
            {subtitle !== ACCOUNT_TYPE_LABEL[account.type] && (
              <span className="sr-only">{ACCOUNT_TYPE_LABEL[account.type]} · </span>
            )}
            {subtitle}
          </p>
        </div>
        {account.archived && <Badge variant="secondary">Arquivada</Badge>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              ref={menuButton}
              variant="ghost"
              size="icon-sm"
              aria-label={`Ações de ${account.name}`}
            >
              <EllipsisVertical aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setOpenDialog('edit')}>Editar</DropdownMenuItem>
            {account.archived ? (
              <DropdownMenuItem onSelect={() => unarchive.mutate(account.id)}>
                Reativar
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => setOpenDialog('archive')}>
                Arquivar
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {/* o sinal dos negativos vem do Intl, por isso a cor não é a única pista */}
      <p
        className={cn(
          'mt-3 font-heading text-2xl font-semibold tabular-nums',
          Number(account.balance) < 0 && !account.archived && 'text-erro-texto',
        )}
      >
        <span className="sr-only">Saldo: </span>
        {money(account.balance, locale, account.currency)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{details(account, today, locale)}</p>
      <CreditUsage account={account} locale={locale} />

      <AccountFormDialog
        account={account}
        open={openDialog === 'edit'}
        onCloseAutoFocus={focusMenuButton}
        onOpenChange={closeDialog}
      />
      <AlertDialog open={openDialog === 'archive'} onOpenChange={closeDialog}>
        <AlertDialogContent onCloseAutoFocus={focusMenuButton}>
          <AlertDialogHeader>
            <AlertDialogTitle className="wrap-anywhere">
              Arquivar &quot;{account.name}&quot;?
            </AlertDialogTitle>
            <p className="text-sm font-medium tabular-nums">
              Saldo {money(account.balance, locale, account.currency)} · {account.transactionCount}{' '}
              {account.transactionCount === 1 ? 'transação' : 'transações'}
            </p>
            <AlertDialogDescription>
              A conta deixa de aparecer nos formulários e não recebe novas transações. As que já tem
              ficam guardadas. As recorrências desta conta ficam em pausa. Podes reativá-la mais
              tarde.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {/* só avisa: arquivar com saldo é permitido */}
          {Number(account.balance) !== 0 && (
            <Notice tone="warning">
              A conta ainda tem {money(account.balance, locale, account.currency)}. Se o dinheiro já
              está noutro sítio, transfere-o antes de arquivares.
            </Notice>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => archive.mutate(account.id)}>
              Arquivar conta
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
