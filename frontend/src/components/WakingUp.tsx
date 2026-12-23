/** Enquanto a API acorda (lib/start.ts). Desenhado antes da app: não usa sessão, rotas nem dados. */
export function WakingUp() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <span
        aria-hidden="true"
        className="size-8 animate-spin rounded-full border-2 border-muted border-t-primary motion-reduce:animate-none"
      />
      <div role="status" className="space-y-1">
        <p className="font-heading text-xl font-semibold">A acordar o servidor…</p>
        <p className="text-sm text-muted-foreground">
          Adormece quando ninguém o usa. Pode demorar cerca de um minuto.
        </p>
      </div>
    </main>
  )
}
