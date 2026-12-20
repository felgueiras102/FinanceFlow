import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import type { Me } from '@/features/auth/useSession'
import { useUpdateSettings, type SettingsValues } from './api'

/**
 * O formulário da região. Parte do perfil e volta a ele depois de guardar (o `values` repõe o
 * formulário quando a sessão em cache muda), por isso `isDirty` diz se há alterações por guardar.
 */
export function useSettingsForm(me: Me) {
  const values = useMemo<SettingsValues>(
    () => ({ locale: me.locale, timezone: me.timezone, baseCurrency: me.baseCurrency }),
    [me.locale, me.timezone, me.baseCurrency],
  )
  const form = useForm<SettingsValues>({ values })
  const save = useUpdateSettings()
  const { isDirty, dirtyFields } = form.formState

  const submit = form.handleSubmit((draft) => {
    // só o que mudou: ver o useUpdateSettings
    const fields = Object.keys(dirtyFields) as (keyof SettingsValues)[]
    const changes = Object.fromEntries(fields.map((field) => [field, draft[field]]))
    save.mutate(changes, {
      onError: (e) =>
        applyApiErrors(form, e, 'Não foi possível guardar as definições. Tenta de novo.'),
    })
  })

  return { form, submit, saving: save.isPending, isDirty }
}
