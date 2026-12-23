import { useEffect, useRef, useState } from 'react'
import { LockedField } from '@/components/LockedField'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Notice } from '@/features/auth/Notice'
import { TABLE_FRAME } from '@/features/transactions/tableStyles'
import { cn } from '@/lib/utils'
import { useMapImport } from './api'
import {
  assignRole,
  DATE_FORMAT_LABEL,
  DECIMAL_LABEL,
  delimiterLabel,
  guessDateFormat,
  guessDecimalSeparator,
  guessRoles,
  looksLikeHeader,
  ROLE_LABEL,
  ROLES,
  rolesFromMapping,
  toMapping,
  type Role,
} from './mapping'
import { mappingError } from './messages'
import { DATE_FORMATS, type DateFormat, type DecimalSeparator, type ImportBatch } from './types'
import { WizardActions } from './WizardShell'

type Props = {
  batch: ImportBatch
  onBack: () => void
  /** Depois de a API validar as linhas. */
  onDone: () => void
}

/** O número de linhas que a tabela mostra de facto: o cabeçalho, quando o há, não conta. */
function previewText(rows: number) {
  if (rows === 0) return 'O ficheiro não tem linhas para mostrar.'
  return rows === 1 ? 'Mostramos a primeira linha.' : `Mostramos as primeiras ${rows} linhas.`
}

/**
 * Passo 2 (Figma "Mapear colunas"): a escolha de cada coluna fica no cabeçalho da tabela, por baixo
 * do nome que vem no ficheiro. Sugere o mapeamento a partir dos nomes, para o caso comum ficar a um
 * clique.
 */
export function MappingStep({ batch, onBack, onDone }: Props) {
  // A API manda a pré-visualização (UPLOADED e VALIDATED); sem ela, usam-se as linhas (sem cabeçalho).
  const fromFile = !!batch.preview
  const sample = batch.preview ?? batch.rows.items.slice(0, 5).map((row) => row.raw)
  const columns = Math.max(0, ...sample.map((row) => row.length))

  const [hasHeader, setHasHeader] = useState(
    () => batch.mapping?.hasHeader ?? (fromFile && !!sample[0] && looksLikeHeader(sample[0])),
  )
  const headerRow = fromFile && hasHeader ? sample[0] : undefined
  const body = (fromFile && hasHeader ? sample.slice(1) : sample).slice(0, 5)
  const names = Array.from(
    { length: columns },
    (_, i) => headerRow?.[i]?.trim() || `Coluna ${i + 1}`,
  )

  const [roles, setRoles] = useState<Role[]>(() => {
    if (batch.mapping) return rolesFromMapping(batch.mapping, columns)
    const guessed = headerRow ? guessRoles(names) : []
    return Array.from({ length: columns }, (_, i) => guessed[i] ?? 'ignore')
  })
  const valuesOf = (wanted: Role[]) =>
    body.flatMap((row) => row.filter((_, i) => wanted.includes(roles[i])))
  const [dateFormat, setDateFormat] = useState<DateFormat>(
    () => batch.mapping?.dateFormat ?? guessDateFormat(valuesOf(['date']).concat(body.flat())),
  )
  const [decimal, setDecimal] = useState<DecimalSeparator>(
    () =>
      batch.mapping?.decimalSeparator ??
      guessDecimalSeparator(valuesOf(['amount', 'debit', 'credit'])),
  )

  const [error, setError] = useState<string | null>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const map = useMapImport(batch.id)

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  function submit() {
    const mapping = toMapping(roles, { dateFormat, decimalSeparator: decimal, hasHeader })
    if (typeof mapping === 'string') return setError(mapping)
    setError(null)
    map.mutate(mapping, { onSuccess: onDone, onError: (e) => setError(mappingError(e)) })
  }

  const busy = map.isPending

  return (
    <div className="space-y-4">
      {/* quebra de linha em vez de espremer: cada campo mantém uma largura legível */}
      <div className="flex flex-wrap items-start gap-4">
        <Field className="min-w-48 flex-1 basis-48 gap-1.5">
          <FieldLabel htmlFor="map-date-format" className="text-xs text-muted-foreground">
            Formato da data
          </FieldLabel>
          <Select
            value={dateFormat}
            onValueChange={(v) => setDateFormat(v as DateFormat)}
            disabled={busy}
          >
            <SelectTrigger id="map-date-format" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {DATE_FORMATS.map((format) => (
                <SelectItem key={format} value={format}>
                  {DATE_FORMAT_LABEL[format]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field className="min-w-48 flex-1 basis-48 gap-1.5">
          <FieldLabel htmlFor="map-decimal" className="text-xs text-muted-foreground">
            Casas decimais
          </FieldLabel>
          <Select
            value={decimal}
            onValueChange={(v) => setDecimal(v as DecimalSeparator)}
            disabled={busy}
          >
            <SelectTrigger id="map-decimal" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {(Object.keys(DECIMAL_LABEL) as DecimalSeparator[]).map((separator) => (
                <SelectItem key={separator} value={separator}>
                  {DECIMAL_LABEL[separator]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="min-w-56 flex-1 basis-56">
          <LockedField
            id="map-delimiter"
            label="Separador"
            value={delimiterLabel(batch.delimiter)}
            help="Detetado no ficheiro."
          />
        </div>
        <div className="flex min-w-64 items-center gap-2.5 xl:pt-7">
          <Switch
            id="map-has-header"
            checked={hasHeader}
            onCheckedChange={setHasHeader}
            disabled={busy || !fromFile}
          />
          <label htmlFor="map-has-header" className="text-[0.8125rem] font-medium">
            A primeira linha tem os nomes das colunas
          </label>
        </div>
      </div>

      <div className={TABLE_FRAME}>
        <Table>
          <TableCaption className="sr-only">
            As primeiras linhas do ficheiro, com o papel de cada coluna por cima
          </TableCaption>
          <TableHeader className="bg-muted">
            <TableRow className="hover:bg-transparent">
              {names.map((name, i) => (
                <TableHead key={i} scope="col" className="h-auto px-3 py-2.5 align-top">
                  <span className="block pb-1.5 text-[0.6875rem] tracking-wider text-muted-foreground uppercase">
                    {name}
                  </span>
                  <Select
                    value={roles[i]}
                    onValueChange={(role) => setRoles(assignRole(roles, i, role as Role))}
                    disabled={busy}
                  >
                    <SelectTrigger
                      size="sm"
                      aria-label={`Papel da coluna ${name}`}
                      className={cn(
                        'w-32 text-[0.8125rem] font-semibold',
                        roles[i] === 'description' && 'xl:w-64',
                        roles[i] === 'ignore'
                          ? 'text-muted-foreground'
                          : 'border-acento text-texto-destaque',
                      )}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {ROLE_LABEL[role]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {body.map((row, r) => (
              <TableRow key={r} className="hover:bg-transparent">
                {names.map((_, i) => (
                  <TableCell
                    key={i}
                    className={cn(
                      'px-3 py-2.5 font-mono text-xs',
                      roles[i] === 'ignore' && 'text-muted-foreground',
                    )}
                  >
                    {row[i]}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Notice tone="info">
        Se o teu banco usa uma só coluna com sinal, escolhe "Valor" em vez de "Débito" e "Crédito".
      </Notice>
      {error && (
        <div ref={errorRef} tabIndex={-1} className="rounded-lg outline-none">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <p role="status" className="sr-only">
        {busy ? 'A validar as linhas…' : ''}
      </p>
      <WizardActions start={fromFile ? previewText(body.length) : 'Mostramos algumas linhas.'}>
        <Button variant="outline" onClick={onBack} disabled={busy}>
          Voltar
        </Button>
        <Button onClick={submit} disabled={busy || columns === 0}>
          {busy ? 'A validar…' : 'Continuar'}
        </Button>
      </WizardActions>
    </div>
  )
}
