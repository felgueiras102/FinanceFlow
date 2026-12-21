import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useUpdateName } from './api'

const MAX = 100

/** O nome é opcional: só serve para cumprimentar ("Olá, Ana") e para as iniciais do avatar. */
export function NameForm({ name }: { name: string | null }) {
  const [value, setValue] = useState(name ?? '')
  const update = useUpdateName()
  const changed = value.trim() !== (name ?? '')
  const tooLong = value.trim().length > MAX

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (changed && !tooLong) update.mutate(value.trim())
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-1.5 border-t pt-4">
      <Label htmlFor="profile-name" className="text-xs text-muted-foreground">
        Nome
      </Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="profile-name"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          autoComplete="name"
          aria-invalid={tooLong}
          aria-describedby="profile-name-message"
          className="max-w-xs min-w-48 flex-1"
        />
        <Button type="submit" variant="outline" disabled={!changed || tooLong || update.isPending}>
          Guardar nome
        </Button>
      </div>
      <p
        id="profile-name-message"
        role={tooLong || update.isError ? 'alert' : undefined}
        className={
          tooLong || update.isError ? 'text-xs text-erro-texto' : 'text-xs text-muted-foreground'
        }
      >
        {tooLong
          ? 'O nome é demasiado longo.'
          : update.isError
            ? 'Não foi possível guardar o nome. Tenta de novo.'
            : 'Opcional. Aparece no menu e no painel.'}
      </p>
    </form>
  )
}
