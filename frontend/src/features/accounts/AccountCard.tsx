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
import { money, monthName } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AccountFormDialog } from './AccountFormDialog'
import { useArchiveAccount } from './api'
import { CreditUsage } from './CreditUsage'
import { ACCOUNT_TYPE_LABEL, type Account, type AccountType } from './types'

const ICONS: Record<AccountType, LucideIcon> = {
  CHECKING: Landmark,
  SAVINGS: PiggyBank,
  CASH: Coins,
  CREDIT_CARD: CreditCard,
}

/** "86 transações", e nas arquivadas "214 transações · arquivada em janeiro de 2026". */
function details({ transactionCount, archived, archivedAt }: Account, locale: string) {
  const count = `${transactionCount} ${transactionCount === 1 ? 'transação' : 'transações'}`
  if (!archived || !archivedAt) return count
  const month = monthName(archivedAt.slice(0, 10), locale, 'long')
  return `${count} · arquivada em ${month} de ${archivedAt.slice(0, 4)}`
}

export function AccountCard({ account, locale }: { account: Account; locale: string }) {
  const [openDialog, setOpenDialog] = useState<'edit' | 'archive' | null>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const archive = useArchiveAccount()
  const Icon = ICONS[account.type]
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
          <p className="text-xs text-muted-foreground">{ACCOUNT_TYPE_LABEL[account.type]}</p>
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
            {!account.archived && (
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
      <p className="mt-1 text-xs text-muted-foreground">{details(account, locale)}</p>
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
              Arquivar a conta {account.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Deixa de aparecer nas listas, mas o histórico mantém-se.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => archive.mutate(account.id)}>
              Arquivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
