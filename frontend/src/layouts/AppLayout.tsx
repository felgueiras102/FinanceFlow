import { NavLink, Outlet } from 'react-router'
import { UserMenu } from '@/features/auth/UserMenu'

export function AppLayout() {
  return (
    <div className="min-h-screen">
      <header className="flex items-center gap-6 border-b px-6 py-3">
        <span className="font-semibold">FinanceFlow</span>
        <nav>
          <NavLink
            to="/"
            end
            className={({ isActive }) => (isActive ? 'font-medium' : 'text-muted-foreground')}
          >
            Overview
          </NavLink>
        </nav>
        <div className="ml-auto min-w-0">
          <UserMenu />
        </div>
      </header>
      <main className="p-6">
        <Outlet />
      </main>
    </div>
  )
}
