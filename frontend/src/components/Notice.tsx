import type { ReactNode } from 'react'

/** An error that screen readers announce as soon as it appears. */
export function ErrorNotice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-danger-soft px-4 py-3 text-sm text-danger"
    >
      <p>{children}</p>
      {action}
    </div>
  )
}

export function Loading({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="py-6 text-sm text-muted">
      {children}
    </p>
  )
}
