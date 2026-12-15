import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { endSession, useSession } from './useSession'

export function UserMenu() {
  const { data: me } = useSession()
  const qc = useQueryClient()
  const navigate = useNavigate()

  async function logout() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' })
    } catch {
      toast.error('Não foi possível terminar a sessão. Tenta novamente.')
      return
    }
    await endSession(qc)
    await navigate('/login', { replace: true })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="max-w-full">
          <span className="truncate">{me?.email}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void logout()}>Terminar sessão</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
