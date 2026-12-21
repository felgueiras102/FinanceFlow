import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { LockedField } from '@/components/LockedField'
import { SegmentedRadio } from '@/components/SegmentedRadio'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SelectItem } from '@/components/ui/select'
import { Notice } from '@/features/auth/Notice'
import { applyApiErrors } from '@/features/auth/apply-api-errors'
import { problemCode } from '@/lib/api'
import { useCreateCategory, useUpdateCategory } from './api'
import { KIND_LABEL, KIND_OPTIONS, parentOptions, type Category, type CategoryKind } from './tree'

// As regras espelham as do backend (CreateCategoryInput e UpdateCategoryInput).
const categorySchema = z.object({
  name: z.string().trim().min(1, 'Indica um nome.').max(100, 'O nome é demasiado longo.'),
  kind: z.enum(['INCOME', 'EXPENSE']),
  parentId: z.string(),
})

type CategoryValues = z.infer<typeof categorySchema>

type FormProps = {
  /** Sem ela, cria uma categoria nova. */
  category?: Category
  kind: CategoryKind
  /** Categoria-mãe já escolhida, ao criar. */
  parentId?: string
  /** Todas as categorias, com as arquivadas. */
  all: Category[]
}

type Props = FormProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
}

export function CategoryFormDialog({ open, onOpenChange, onCloseAutoFocus, ...form }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Sem descrição: cada campo tem a sua ajuda.
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:max-w-130"
      >
        <DialogHeader>
          <DialogTitle className="text-xl">
            {form.category ? 'Editar categoria' : 'Nova categoria'}
          </DialogTitle>
        </DialogHeader>
        <CategoryForm {...form} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function CategoryForm({
  category,
  kind: initialKind,
  parentId = '',
  all,
  onSaved,
}: FormProps & { onSaved: () => void }) {
  const create = useCreateCategory()
  const update = useUpdateCategory()
  const form = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? '',
      kind: initialKind,
      parentId: category ? (category.parentId ?? '') : parentId,
    },
  })
  const kind = useWatch({ control: form.control, name: 'kind' })
  // A API também conta as subcategorias arquivadas.
  const hasChildren = !!category && all.some((c) => c.parentId === category.id)

  const onSubmit = form.handleSubmit(async (values) => {
    const body = { name: values.name, parentId: values.parentId || null }
    try {
      if (!category) {
        await create.mutateAsync({ ...body, kind: values.kind })
      } else if (body.parentId === category.parentId) {
        await update.mutateAsync({ id: category.id, name: body.name })
      } else {
        await update.mutateAsync({ id: category.id, ...body })
      }
      onSaved()
    } catch (e) {
      if (problemCode(e) === 'CATEGORY_NAME_TAKEN') {
        form.setError('name', {
          message: values.parentId
            ? 'Já existe uma subcategoria com este nome aqui.'
            : 'Já existe uma categoria com este nome.',
        })
        return
      }
      applyApiErrors(form, e)
    }
  })

  const { errors, isSubmitting } = form.formState

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {errors.root && <Notice tone="error">{errors.root.message}</Notice>}
      {!category && (
        <SegmentedRadio
          label="Tipo"
          options={KIND_OPTIONS}
          value={kind}
          onValueChange={(next) => {
            form.setValue('kind', next)
            // a categoria-mãe tem de ser do mesmo tipo
            form.setValue('parentId', '')
          }}
        />
      )}
      <TextField form={form} name="name" label="Nome" autoComplete="off" />
      <SelectField
        form={form}
        name="parentId"
        label="Categoria-mãe"
        emptyOption="Nenhuma (categoria de topo)"
        disabled={hasChildren}
        help={
          hasChildren
            ? 'Esta categoria tem subcategorias, por isso não pode ficar dentro de outra.'
            : `Opcional. Só aparecem categorias de ${KIND_LABEL[kind].toLowerCase()} do primeiro nível.`
        }
      >
        {parentOptions(all, kind, category).map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}
          </SelectItem>
        ))}
      </SelectField>
      {category && (
        <LockedField id="kind" label="Tipo" value={KIND_LABEL[kind]} help="O tipo não se muda." />
      )}
      <DialogFooter className="m-0 border-0 bg-transparent p-0 pt-2">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isSubmitting}>
          {category ? 'Guardar' : 'Criar categoria'}
        </Button>
      </DialogFooter>
    </form>
  )
}
