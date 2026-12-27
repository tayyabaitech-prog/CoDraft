import type { ComponentProps } from 'react'
import type { ShareRole } from '../types'

interface RoleSelectProps extends Omit<ComponentProps<'select'>, 'value' | 'onChange'> {
  value: ShareRole
  onChange: (role: ShareRole) => void
}

export function RoleSelect({ value, onChange, ...props }: RoleSelectProps) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value as ShareRole)}
      className="h-10 rounded-md border border-muted/60 bg-page px-2 text-base disabled:opacity-60 sm:text-sm"
      {...props}
    >
      <option value="viewer">Can view</option>
      <option value="editor">Can edit</option>
    </select>
  )
}
