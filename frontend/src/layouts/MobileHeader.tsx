import { useLocation } from 'react-router'
import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { UserMenu } from '@/features/auth/UserMenu'
import { isCurrent, NAV_ITEMS } from './navigation'

/** Em telemóvel o menu está escondido: o cabeçalho abre-o e diz em que página se está. */
export function MobileHeader() {
  const { isMobile } = useSidebar()
  const { pathname } = useLocation()
  if (!isMobile) return null
  // o assistente esconde o seu título em telemóvel: é o cabeçalho que o diz (Figma "Telemóvel")
  const title = pathname.startsWith('/imports/')
    ? 'Importar extrato'
    : (NAV_ITEMS.find((item) => isCurrent(item, pathname))?.label ?? 'FinanceFlow')

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-2 bg-sidebar px-2 text-white">
      <SidebarTrigger
        size="icon"
        aria-label="Abrir menu"
        className="hover:bg-sidebar-accent hover:text-white"
      />
      <span className="flex-1 truncate font-semibold">{title}</span>
      <UserMenu compact />
    </header>
  )
}
