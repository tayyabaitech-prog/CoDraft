import { useId, type ComponentProps } from 'react'

interface TextFieldProps extends ComponentProps<'input'> {
  label: string
}

export function TextField({ label, className = '', ...props }: TextFieldProps) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {/* 16px text stops iOS from zooming the page when the field is focused. */}
      <input
        id={id}
        className="h-10 w-full rounded-md border border-muted/60 bg-page px-3 text-base read-only:bg-desk disabled:opacity-60"
        {...props}
      />
    </div>
  )
}
