import { useEffect, useMemo, type ReactNode } from 'react'
import { Controller, useWatch, type Path } from 'react-hook-form'
import { useBlocker, useLocation } from 'react-router'
import { Lock } from 'lucide-react'
import { SegmentedRadio } from '@/components/SegmentedRadio'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Notice } from '@/features/auth/Notice'
import { useSession, type Me } from '@/features/auth/useSession'
import { CategoryManager } from '@/features/categories/CategoryManager'
import { CardTitle } from '@/features/profile/CardTitle'
import { currencyLabel, money, numericDate } from '@/lib/format'
import { useTheme, type Theme } from '@/lib/theme'
import { useSettingsForm } from './useSettingsForm'
import { currencies, LOCALES, timeZones } from './options'
import type { SettingsValues } from './api'

const FORM_ID = 'region-settings'

const THEMES = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'system', label: 'Sistema' },
] as const satisfies readonly { value: Theme; label: string }[]

/** Definições (Figma "Definições"): região e formatos, aspeto e categorias. */
export function SettingsPage() {
  const { data: me } = useSession()
  return me ? (
    <SettingsContent me={me} />
  ) : (
    <Skeleton role="status" aria-label="A carregar…" className="h-96 rounded-xl" />
  )
}

function SettingsContent({ me }: { me: Me }) {
  const { form, submit, saving, isDirty } = useSettingsForm(me)
  const { hash } = useLocation()

  // o endereço antigo das categorias (/categories) chega aqui com "#categorias"
  useEffect(() => {
    if (hash === '#categorias') document.getElementById('categorias')?.scrollIntoView()
  }, [hash])

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Definições</h1>
          <p className="text-sm text-muted-foreground">Região, aspeto e categorias</p>
        </div>
        <Button
          type="submit"
          form={FORM_ID}
          className="max-md:w-full"
          disabled={!isDirty || saving}
        >
          {saving ? 'A guardar…' : 'Guardar definições'}
        </Button>
      </header>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="grid gap-4">
          <RegionCard me={me} form={form} onSubmit={submit} />
          <AppearanceCard />
        </div>
        <CategoryManager />
      </div>
      <UnsavedChangesDialog when={isDirty && !saving} />
    </section>
  )
}

type Form = ReturnType<typeof useSettingsForm>['form']

function RegionCard({ me, form, onSubmit }: { me: Me; form: Form; onSubmit: () => void }) {
  const draft = useWatch({ control: form.control }) as SettingsValues
  const zones = useMemo(() => timeZones(me.timezone), [me.timezone])
  const locked = !me.canChangeBaseCurrency
  const rootError = form.formState.errors.root?.message

  return (
    <Card className="gap-4 px-5 py-5">
      <CardTitle
        title="Região e formatos"
        description="Aplicam-se a montantes, datas e relatórios."
      />
      <form id={FORM_ID} onSubmit={onSubmit} noValidate className="divide-y border-t">
        {rootError && (
          <div className="py-3">
            <Notice tone="error">{rootError}</Notice>
          </div>
        )}
        <SelectRow
          form={form}
          name="locale"
          label="Idioma e formatos"
          help="Define como aparecem as datas e os números. Os textos continuam em português."
          options={LOCALES.map(({ value, label }) => ({ value, label }))}
        />
        <SelectRow
          form={form}
          name="timezone"
          label="Fuso horário"
          help="Decide em que dia e mês entra cada transação."
          options={zones.map((zone) => ({ value: zone, label: zone }))}
        />
        <SelectRow
          form={form}
          name="baseCurrency"
          label="Moeda base"
          help={
            locked
              ? 'Já não pode mudar: tens contas, transações, orçamentos ou objetivos.'
              : 'A moeda das contas e dos relatórios. Só muda antes de criares contas, orçamentos ou objetivos.'
          }
          disabled={locked}
          options={currencies(me.baseCurrency).map((code) => ({
            value: code,
            label: currencyLabel(code, draft.locale ?? me.locale),
          }))}
        />
      </form>
      {/* o exemplo usa os valores por guardar: vê-se o efeito antes de decidir */}
      <p
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-4 py-2.5 text-sm"
      >
        <span className="text-muted-foreground">Exemplo</span>
        <span className="font-semibold tabular-nums">
          {numericDate('2026-03-31', draft.locale)} ·{' '}
          {money('1234.56', draft.locale, draft.baseCurrency)}
        </span>
      </p>
    </Card>
  )
}

type SelectRowProps = {
  form: Form
  name: Path<SettingsValues>
  label: string
  help: ReactNode
  options: { value: string; label: string }[]
  disabled?: boolean
}

/** Uma linha do Figma: o nome e a ajuda à esquerda, a lista à direita. */
function SelectRow({ form, name, label, help, options, disabled }: SelectRowProps) {
  const id = `settings-${name}`
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState: { error } }) => (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
          <div className="min-w-48 flex-1">
            <label htmlFor={id} className="text-sm font-medium">
              {label}
            </label>
            <p id={`${id}-help`} className="text-xs text-muted-foreground">
              {help}
            </p>
            {error?.message && (
              <p id={`${id}-error`} role="alert" className="text-xs text-erro-texto">
                {error.message}
              </p>
            )}
          </div>
          {disabled ? (
            // bloqueado: o valor com um cadeado, como no Figma "Definições", e não uma lista
            <div className="relative w-full sm:w-60">
              <Input
                id={id}
                value={options.find((option) => option.value === field.value)?.label ?? ''}
                disabled
                aria-describedby={`${id}-help`}
              />
              <Lock
                aria-hidden="true"
                className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-texto-suave"
              />
            </div>
          ) : (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                id={id}
                ref={field.ref}
                onBlur={field.onBlur}
                className="w-full sm:w-60"
                aria-invalid={!!error}
                aria-describedby={error ? `${id}-help ${id}-error` : `${id}-help`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" className="max-h-72">
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      )}
    />
  )
}

/** "Aspeto": aplica-se logo, sem "Guardar", e fica neste dispositivo. */
function AppearanceCard() {
  const { theme, setTheme } = useTheme()
  return (
    <Card className="gap-4 px-5 py-5">
      <CardTitle title="Aspeto" description="A escolha fica guardada neste dispositivo." />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t pt-3">
        <div>
          <p className="text-sm font-medium">Tema</p>
          <p className="text-xs text-muted-foreground">Claro, escuro, ou o do sistema.</p>
        </div>
        <SegmentedRadio
          label="Tema"
          options={THEMES}
          value={theme}
          onValueChange={setTheme}
          size="sm"
        />
      </div>
    </Card>
  )
}

/** Sair da página com alterações por guardar pede confirmação (e recarregar, a do browser). */
function UnsavedChangesDialog({ when }: { when: boolean }) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (!when) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [when])

  return (
    <AlertDialog
      open={blocker.state === 'blocked'}
      onOpenChange={(open) => !open && blocker.state === 'blocked' && blocker.reset()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Tens alterações por guardar</AlertDialogTitle>
          <AlertDialogDescription>
            Se saíres agora, as mudanças à região e aos formatos perdem-se.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => blocker.reset?.()}>Ficar</AlertDialogCancel>
          <AlertDialogAction onClick={() => blocker.proceed?.()}>
            Sair sem guardar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
