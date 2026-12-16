import { useForm, useWatch } from 'react-hook-form'
import { SelectField } from '@/components/SelectField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Notice } from '@/features/auth/Notice'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { ApiError } from '@/lib/api'
import { useArchiveCategory } from './api'
import { CategoryOptions } from './CategoryOptions'
import type { Category } from './tree'

type Props = {
  category: Category
  all: Category[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
}

export function ArchiveCategoryDialog({
  category,
  all,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:max-w-135"
      >
        <DialogHeader>
          <DialogTitle className="text-xl wrap-anywhere">Arquivar «{category.name}»?</DialogTitle>
          <DialogDescription>
            Deixa de aparecer nos formulários. Escolhe o que fazer às transações que já tem.
          </DialogDescription>
        </DialogHeader>
        <ArchiveForm category={category} all={all} onArchived={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function ArchiveForm({
  category,
  all,
  onArchived,
}: Pick<Props, 'category' | 'all'> & { onArchived: () => void }) {
  const archive = useArchiveCategory()
  const form = useForm({ defaultValues: { reassignToCategoryId: '' } })
  const target = useWatch({ control: form.control, name: 'reassignToCategoryId' })
  const targets = all.filter((c) => c.kind === category.kind && !c.archived && c.id !== category.id)

  const onSubmit = form.handleSubmit(async ({ reassignToCategoryId }) => {
    try {
      await archive.mutateAsync({ id: category.id, reassignToCategoryId })
      onArchived()
    } catch (e) {
      if (e instanceof ApiError && e.problem.status === 409) {
        form.setError('root', { message: 'Arquiva ou move primeiro as subcategorias.' })
      } else {
        applyApiErrors(form, e)
      }
    }
  })

  const { errors, isSubmitting } = form.formState

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {errors.root && <Notice tone="error">{errors.root.message}</Notice>}
      <SelectField
        form={form}
        name="reassignToCategoryId"
        label="Mover transações para…"
        emptyOption="Não mover (as transações ficam na categoria arquivada)"
      >
        <CategoryOptions categories={targets} />
      </SelectField>
      <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" variant="destructive" disabled={isSubmitting}>
          {target ? 'Arquivar e mover' : 'Arquivar'}
        </Button>
      </DialogFooter>
    </form>
  )
}
