import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { FileText, Upload } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccounts } from '@/features/accounts/api'
import { Notice } from '@/features/auth/Notice'
import { useFormat } from '@/lib/useFormat'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { useUploadCsv } from './api'
import { fileSize } from './format'
import { fileProblem, uploadProblem, type Problem } from './messages'
import { WizardActions } from './WizardShell'

const FILE_CODES = [
  'FILE_MISSING',
  'FILE_EMPTY',
  'FILE_BINARY',
  'FILE_NOT_CSV',
  'FILE_TOO_LARGE',
  'SEPARATOR_NOT_DETECTED',
  'TOO_MANY_LINES',
  'TOO_MANY_COLUMNS',
]

type Props = {
  /** 403 EMAIL_NOT_VERIFIED: o email não está confirmado. */
  onForbidden: () => void
}

/** Passo 1 (Figma "Carregar ficheiro" e "ficheiro recusado"): a conta e o ficheiro. */
export function UploadStep({ onForbidden }: Props) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const { locale } = useFormat()
  const accounts = useAccounts(false)
  const upload = useUploadCsv()
  const [picked, setPicked] = useState(params.get('accountId') ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const problemRef = useRef<HTMLDivElement>(null)

  const active = accounts.data?.filter((a) => !a.archived) ?? []
  // com uma só conta, já vem escolhida; com várias, a pessoa escolhe (para não importar na errada)
  const accountId = active.some((a) => a.id === picked)
    ? picked
    : active.length === 1
      ? active[0].id
      : ''

  useEffect(() => {
    if (problem) problemRef.current?.focus()
  }, [problem])

  function choose(next: File | undefined) {
    if (!next) return
    const rejected = fileProblem(next)
    setProblem(rejected)
    setFile(rejected ? null : next)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!file || !accountId) return
    upload.mutate(
      { file, accountId },
      {
        onSuccess: (batch) => void navigate(`/imports/${batch.id}`),
        onError: (e) => {
          const { status, code, errors } = e.problem
          // um 403 do CSRF não é o email: fica no formulário, com a mensagem da sessão
          if (code === 'EMAIL_NOT_VERIFIED' || (status === 403 && !code)) return onForbidden()
          if (status === 404 || code === 'ACCOUNT_ARCHIVED') {
            void qc.invalidateQueries({ queryKey: ['accounts'] })
          }
          setProblem(uploadProblem(e, file.name))
          // o ficheiro só sai quando o problema é dele (Figma "ficheiro recusado")
          const fileRejected = code
            ? FILE_CODES.includes(code)
            : status === 413 || (status === 422 && !errors?.accountId)
          if (fileRejected) setFile(null)
        },
      },
    )
  }

  const busy = upload.isPending

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {problem && (
        <div ref={problemRef} tabIndex={-1} className="rounded-lg outline-none">
          <Notice tone="error" title={problem.title}>
            {problem.description}
          </Notice>
        </div>
      )}
      <Card className="gap-4 px-5 py-5">
        <div>
          <h2 className="font-heading text-lg font-semibold">Para que conta?</h2>
          <p className="text-[0.8125rem] text-muted-foreground">
            Todas as transações do ficheiro entram nesta conta.
          </p>
        </div>
        <AccountField
          accounts={accounts}
          active={active}
          value={accountId}
          onChange={setPicked}
          disabled={busy}
        />
      </Card>
      <Card className="gap-4 px-5 py-5">
        <div>
          <h2 className="font-heading text-lg font-semibold">Ficheiro</h2>
          <p className="text-[0.8125rem] text-muted-foreground">
            {problem ? 'Nada foi guardado.' : 'Descarrega o extrato em CSV no site do teu banco.'}
          </p>
        </div>
        <Dropzone onFile={choose} again={!!problem} disabled={busy} />
        {file && (
          <FileChip
            name={file.name}
            size={fileSize(file.size, locale)}
            onRemove={() => setFile(null)}
            disabled={busy}
          />
        )}
      </Card>
      <p role="status" className="sr-only">
        {busy ? 'A carregar o ficheiro…' : ''}
      </p>
      <WizardActions>
        <Button type="submit" disabled={!file || !accountId || busy}>
          {busy ? 'A carregar…' : 'Carregar e continuar'}
        </Button>
      </WizardActions>
    </form>
  )
}

type AccountFieldProps = {
  accounts: ReturnType<typeof useAccounts>
  active: { id: string; name: string }[]
  value: string
  onChange: (id: string) => void
  disabled: boolean
}

function AccountField({ accounts, active, value, onChange, disabled }: AccountFieldProps) {
  if (!accounts.data) {
    return accounts.isError ? (
      <div role="alert" className="space-y-3 text-sm">
        <p>Não foi possível carregar as contas.</p>
        <Button variant="outline" size="sm" onClick={() => void accounts.refetch()}>
          Tentar de novo
        </Button>
      </div>
    ) : (
      <Skeleton className="h-10 max-w-sm" />
    )
  }
  if (active.length === 0) {
    return (
      <p className="text-sm">
        Ainda não tens contas.{' '}
        <Link to="/accounts" className="font-medium text-texto-destaque hover:underline">
          Cria uma conta
        </Link>{' '}
        para receber as transações.
      </p>
    )
  }
  return (
    <Field className="max-w-[26.25rem] gap-1.5">
      <FieldLabel htmlFor="import-account" className="text-xs text-muted-foreground">
        Conta
      </FieldLabel>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id="import-account" className="w-full">
          <SelectValue placeholder="Escolhe a conta" />
        </SelectTrigger>
        <SelectContent position="popper">
          {active.map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

type DropzoneProps = {
  onFile: (file: File | undefined) => void
  /** Depois de um ficheiro recusado. */
  again: boolean
  disabled: boolean
}

/** Arrastar o ficheiro ou escolhê-lo: o input é real, e o botão é a sua label. */
function Dropzone({ onFile, again, disabled }: DropzoneProps) {
  const isMobile = useIsMobile()
  const [over, setOver] = useState(false)
  const id = useId()

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        if (!disabled) setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        if (!disabled) onFile(e.dataTransfer.files[0])
      }}
      className={cn(
        'flex flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-input bg-background/60 px-6 py-10 text-center transition-colors',
        over && 'border-acento bg-accent/50',
      )}
    >
      <Upload aria-hidden="true" className="mb-1 size-7 text-texto-destaque" />
      <p className="font-heading text-xl font-semibold">
        {again
          ? 'Escolhe outro ficheiro'
          : isMobile
            ? 'Escolhe o ficheiro'
            : 'Arrasta o ficheiro para aqui'}
      </p>
      <p id={`${id}-help`} className="text-[0.8125rem] text-muted-foreground">
        CSV do banco, até 5 MB e 10 000 linhas
      </p>
      <input
        id={id}
        type="file"
        accept=".csv,text/csv"
        aria-describedby={`${id}-help`}
        disabled={disabled}
        className="peer sr-only"
        onChange={(e) => {
          onFile(e.target.files?.[0])
          // permite voltar a escolher o mesmo ficheiro depois de o retirar
          e.target.value = ''
        }}
      />
      <label
        htmlFor={id}
        className={cn(
          buttonVariants({ variant: 'outline' }),
          'mt-3 cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-disabled:cursor-not-allowed peer-disabled:opacity-60',
        )}
      >
        Escolher ficheiro
      </label>
    </div>
  )
}

type FileChipProps = { name: string; size: string; onRemove: () => void; disabled: boolean }

function FileChip({ name, size, onRemove, disabled }: FileChipProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border px-4 py-3">
      <span className="grid size-[2.125rem] shrink-0 place-items-center rounded-[9px] bg-accent text-accent-foreground">
        <FileText aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{name}</p>
        <p className="text-xs text-muted-foreground">{size}</p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="text-muted-foreground"
        aria-label={`Retirar ${name}`}
        disabled={disabled}
        onClick={onRemove}
      >
        Retirar
      </Button>
    </div>
  )
}
