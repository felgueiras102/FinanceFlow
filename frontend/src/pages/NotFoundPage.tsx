import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <main className="space-y-2 p-6">
      <h1 className="text-2xl font-semibold">Página não encontrada</h1>
      <Link to="/" className="underline">
        Voltar ao início
      </Link>
    </main>
  )
}
