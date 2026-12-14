import { Button } from '@/components/ui/button'

export default function App() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">FinanceFlow</h1>
      <Button onClick={() => window.alert('Funciona!')}>Guardar</Button>
    </main>
  )
}
