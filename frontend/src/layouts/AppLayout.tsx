import { Outlet } from 'react-router'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppSidebar } from './AppSidebar'
import { MobileHeader } from './MobileHeader'

export function AppLayout() {
  return (
    <TooltipProvider>
      {/* aberto a partir de 1024 px; entre 768 e 1023 px só com ícones */}
      <SidebarProvider defaultOpen={window.matchMedia('(min-width: 1024px)').matches}>
        <AppSidebar />
        {/* min-w-0: um filho largo, como uma tabela, não empurra a página para o lado */}
        <SidebarInset className="min-w-0">
          <MobileHeader />
          <div className="min-w-0 flex-1 p-4 md:p-6 lg:p-8">
            <Outlet />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
