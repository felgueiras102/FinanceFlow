import { cn } from '@/lib/utils'

// Só uma indicação: a regra que conta é o mínimo de 12 caracteres (schemas.ts).
function strength(password: string) {
  if (password.length < 12) return { bars: 2, label: 'fraca' }
  if (password.length < 16) return { bars: 3, label: 'boa' }
  return { bars: 4, label: 'forte' }
}

export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null
  const { bars, label } = strength(password)
  const weak = bars === 2

  return (
    <div className="space-y-2">
      <div aria-hidden="true" className="flex gap-1">
        {[1, 2, 3, 4].map((bar) => (
          <div
            key={bar}
            className={cn(
              'h-1 flex-1 rounded-full bg-muted',
              bar <= bars && (weak ? 'bg-aviso' : 'bg-acento'),
            )}
          />
        ))}
      </div>
      <p className={cn('text-xs font-medium', weak ? 'text-aviso-texto' : 'text-sucesso-texto')}>
        Força: {label}
      </p>
    </div>
  )
}
