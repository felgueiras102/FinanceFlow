import { Link, useLocation } from 'react-router'
import { Logo } from '@/components/Logo'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { UserMenu } from '@/features/auth/UserMenu'
import { isCurrent, NAV_GROUPS, type NavItem } from './navigation'

/** Só o período passa de página para página; os outros filtros ficam onde estão. */
function periodSearch(search: string) {
  const params = new URLSearchParams(search)
  const from = params.get('from')
  const to = params.get('to')
  return from && to ? `?${new URLSearchParams({ from, to })}` : ''
}

function NavItems({ items, labelledBy }: { items: NavItem[]; labelledBy?: string }) {
  const { pathname, search } = useLocation()
  const { setOpenMobile } = useSidebar()

  return (
    <SidebarMenu className="gap-1" aria-labelledby={labelledBy}>
      {items.map((item) => {
        const { to, label, icon: Icon, period } = item
        const active = isCurrent(item, pathname)
        return (
          <SidebarMenuItem key={to}>
            <SidebarMenuButton asChild isActive={active} tooltip={label}>
              <Link
                to={{ pathname: to, search: period ? periodSearch(search) : '' }}
                aria-current={active ? 'page' : undefined}
                onClick={() => setOpenMobile(false)}
              >
                <Icon aria-hidden="true" />
                <span className="group-data-[collapsible=icon]:sr-only">{label}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )
      })}
    </SidebarMenu>
  )
}

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-6 pt-5 pb-3 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
        <Logo size="sm" className="text-white" />
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Principal">
          {NAV_GROUPS.map(({ label, items }) => {
            const labelId = label && `nav-group-${label.toLowerCase()}`
            return (
              <SidebarGroup
                key={label ?? 'main'}
                className="px-4 group-data-[collapsible=icon]:px-0"
              >
                {label && (
                  // com o menu só em ícones o título esconde-se (estilo do shadcn)
                  <SidebarGroupLabel
                    id={labelId}
                    className="h-7 px-3 text-[0.6875rem] font-semibold tracking-wider text-sidebar-foreground/70 uppercase"
                  >
                    {label}
                  </SidebarGroupLabel>
                )}
                <NavItems items={items} labelledBy={labelId} />
              </SidebarGroup>
            )
          })}
        </nav>
      </SidebarContent>
      <SidebarFooter className="p-4 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
        <UserMenu />
      </SidebarFooter>
      <SidebarRail aria-label="Abrir ou recolher o menu" title="Abrir ou recolher o menu" />
    </Sidebar>
  )
}
