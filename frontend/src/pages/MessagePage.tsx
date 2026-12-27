import type { ReactNode } from 'react'
import { usePageTitle } from '../hooks/usePageTitle'

interface MessagePageProps {
  title: string
  children: ReactNode
  action: ReactNode
}

/** A full page message, for when there is nothing else to show. */
export function MessagePage({ title, children, action }: MessagePageProps) {
  usePageTitle(title)
  return (
    <main className="mx-auto max-w-lg px-6 py-24">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-3 mb-6 text-muted">{children}</p>
      {action}
    </main>
  )
}
