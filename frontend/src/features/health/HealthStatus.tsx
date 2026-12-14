import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'

type Health = { status: string }

export function HealthStatus() {
  const { data, isPending, error } = useQuery({
    queryKey: ['health'],
    queryFn: () => apiFetch<Health>('/health'),
  })

  if (isPending) return <p>A verificar a API…</p>
  if (error) {
    return (
      <p role="alert">
        API indisponível: {error.problem.title} ({error.problem.status})
      </p>
    )
  }
  return (
    <p>
      API: <strong>{data.status}</strong>
    </p>
  )
}
