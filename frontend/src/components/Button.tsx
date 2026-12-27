import type { ComponentProps } from 'react'

const VARIANTS = {
  primary: 'bg-accent text-white border-transparent enabled:hover:bg-accent-strong',
  secondary: 'bg-page text-ink border-line enabled:hover:border-muted',
  quiet: 'border-transparent text-muted enabled:hover:text-ink enabled:hover:bg-ink/5',
  danger: 'bg-danger text-white border-transparent enabled:hover:brightness-90',
}

interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS
}

export function Button({ variant = 'secondary', type = 'button', className = '', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-md border px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}
