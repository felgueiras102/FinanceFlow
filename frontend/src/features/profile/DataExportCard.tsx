import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { SegmentedRadio } from '@/components/SegmentedRadio'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Notice } from '@/features/auth/Notice'
import { useSession } from '@/features/auth/useSession'
import { apiDownload, ApiError, problemCode, SESSION_EXPIRED } from '@/lib/api'

type Format = 'json' | 'csv'

const FORMATS = [
  { value: 'json', label: 'JSON' },
  { value: 'csv', label: 'CSV (ZIP)' },
] as const satisfies readonly { value: Format; label: string }[]

function exportError(e: unknown) {
  const status = e instanceof ApiError ? e.problem.status : undefined
  const code = problemCode(e)
  if (code === 'CSRF_INVALID') return SESSION_EXPIRED
  if (code === 'EMAIL_NOT_VERIFIED' || status === 403) {
    return 'Confirma o teu email antes de exportares os teus dados.'
  }
  if (status === 422) return 'Este formato não está disponível. Escolhe JSON ou CSV.'
  if (status === 429) return 'Já exportaste várias vezes na última hora. Tenta mais tarde.'
  if (status === 0) return 'Não foi possível contactar a FinanceFlow. Verifica a ligação.'
  return 'Não foi possível exportar os teus dados. Tenta de novo.'
}

/** "Os teus dados" (Figma "Perfil", #60): descarrega tudo em JSON, ou em CSV dentro de um ZIP. */
export function DataExportCard() {
  const qc = useQueryClient()
  const { data: me } = useSession()
  const [format, setFormat] = useState<Format>('json')
  const exporter = useMutation({
    mutationFn: (f: Format) =>
      apiDownload(
        `/me/export?format=${f}`,
        { method: 'POST' },
        `financeflow-export.${f === 'json' ? 'json' : 'zip'}`,
      ),
    onSuccess: (filename) => toast.success(`Descarregámos ${filename}`),
    onError: (e) => {
      // o email pode ter deixado de estar confirmado noutro sítio
      if (e.problem.code === 'EMAIL_NOT_VERIFIED') void qc.invalidateQueries({ queryKey: ['me'] })
    },
  })

  const unverified = me ? !me.emailVerified : false
  const busy = exporter.isPending

  return (
    <Card className="gap-4 px-5 py-5">
      <div>
        <h2 className="font-heading text-lg font-semibold">Os teus dados</h2>
        <p className="text-xs text-muted-foreground">
          Contas, categorias, transações, orçamentos e objetivos.
        </p>
      </div>
      <p className="text-sm text-muted-foreground">
        O ficheiro é gerado em JSON e em CSV. Precisas de ter o email verificado.
      </p>
      <SegmentedRadio
        label="Formato"
        options={FORMATS}
        value={format}
        onValueChange={setFormat}
        disabled={busy || unverified}
      />
      {exporter.isError && <Notice tone="error">{exportError(exporter.error)}</Notice>}
      {unverified && (
        <p id="export-reason" className="text-xs text-aviso-texto">
          Confirma o teu email para exportares: enviámos um link para {me?.email}.
        </p>
      )}
      <Button
        variant="outline"
        className="w-full"
        disabled={busy || unverified}
        aria-describedby={unverified ? 'export-reason' : undefined}
        onClick={() => exporter.mutate(format)}
      >
        {busy ? 'A preparar o ficheiro…' : 'Exportar os meus dados'}
      </Button>
      <p role="status" className="sr-only">
        {busy ? 'A preparar o ficheiro…' : ''}
      </p>
    </Card>
  )
}
