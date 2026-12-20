import { Outlet } from 'react-router'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppSidebar } from './AppSidebar'
import { MobileHeader } from './MobileHeader'

export function AppLayout() {
  return (
    <TooltipProvider>
      {/* o primeiro Tab da página: salta o menu (WCAG 2.4.1) */}
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
        className="sr-only rounded-md bg-background px-4 py-2 text-sm font-medium text-foreground shadow-md ring-2 ring-ring focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Saltar para o conteúdo
      </a>
      {/* aberto a partir de 1024 px; entre 768 e 1023 px só com ícones */}
      <SidebarProvider defaultOpen={window.matchMedia('(min-width: 1024px)').matches}>
        <AppSidebar />
        {/* min-w-0: um filho largo, como uma tabela, não empurra a página para o lado */}
        <SidebarInset id="main" tabIndex={-1} className="min-w-0 outline-none">
          <MobileHeader />
          <div className="min-w-0 flex-1 p-4 md:p-6 lg:p-8">
            <Outlet />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
