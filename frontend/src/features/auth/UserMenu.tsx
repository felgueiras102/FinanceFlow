import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { apiFetch, ApiError, problemCode } from '@/lib/api'
import { useTheme, type Theme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { initials } from './initials'
import { endSession, useSession } from './useSession'

const THEME_LABEL: Record<Theme, string> = { light: 'Claro', dark: 'Escuro', system: 'Sistema' }

/** `compact`: só o avatar, para o cabeçalho em telemóvel. */
export function UserMenu({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme()
  const { data: me } = useSession()
  const qc = useQueryClient()
  const navigate = useNavigate()

  async function logout() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' })
    } catch (e) {
      // sem sessão (ou sem um token CSRF que valha), já não há nada para terminar
      const over =
        (e instanceof ApiError && e.problem.status === 401) || problemCode(e) === 'CSRF_INVALID'
      if (!over) {
        toast.error('Não foi possível terminar a sessão. Tenta novamente.')
        return
      }
    }
    await endSession(qc)
    await navigate('/login', { replace: true })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={compact ? 'icon' : 'default'}
          // em telemóvel só há o avatar; com o email à vista, o nome é o texto do botão (WCAG 2.5.3)
          aria-label={compact ? (me?.name ?? me?.email) : undefined}
          className={cn(
            'hover:bg-sidebar-accent hover:text-white focus-visible:ring-sidebar-ring focus-visible:ring-offset-0 aria-expanded:bg-sidebar-accent aria-expanded:text-white dark:hover:bg-sidebar-accent',
            !compact &&
              'h-14 w-full justify-start gap-2.5 bg-white/6 px-3 text-white group-data-[collapsible=icon]:size-10 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0',
          )}
        >
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-[#ddefe5] text-xs font-semibold text-[#0f5a43]"
          >
            {initials(me?.name, me?.email ?? '')}
          </span>
          {!compact && (
            <span className="min-w-0 text-left leading-tight group-data-[collapsible=icon]:hidden">
              <span className="block truncate text-[0.8125rem]">{me?.name ?? me?.email}</span>
              <span className="block text-xs font-normal text-sidebar-foreground">
                Conta pessoal
              </span>
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={compact ? 'bottom' : 'top'}
        align={compact ? 'end' : 'center'}
        className="min-w-48"
      >
        <DropdownMenuItem onSelect={() => void navigate('/profile')}>Perfil</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Tema</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as Theme)}>
          {Object.entries(THEME_LABEL).map(([value, label]) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void logout()}>Terminar sessão</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
