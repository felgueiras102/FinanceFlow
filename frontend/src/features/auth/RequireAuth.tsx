import { Navigate, Outlet, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { useSession } from './useSession'

export function RequireAuth() {
  const { data, isPending, isError, refetch } = useSession()
  const location = useLocation()

  if (isPending) {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        A carregar…
      </p>
    )
  }
  // API em baixo não é o mesmo que sessão terminada: não manda para o login.
  if (isError && !data) {
    return (
      <main className="space-y-4 p-6">
        <p role="alert">Não foi possível carregar a sessão.</p>
        <Button onClick={() => void refetch()}>Tentar novamente</Button>
      </main>
    )
  }
  if (!data) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}
