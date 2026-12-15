import { Link, type LinkProps } from 'react-router'
import { cn } from '@/lib/utils'

export function AuthLink({ className, ...props }: LinkProps) {
  return (
    <Link
      className={cn(
        'text-[0.8125rem] font-semibold text-texto-destaque underline-offset-4 hover:underline',
        className,
      )}
      {...props}
    />
  )
}
