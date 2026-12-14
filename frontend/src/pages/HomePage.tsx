import { Button } from '@/components/ui/button'
import { HealthStatus } from '@/features/health/HealthStatus'

export function HomePage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Overview</h1>
      <HealthStatus />
      <Button>Guardar</Button>
    </section>
  )
}
