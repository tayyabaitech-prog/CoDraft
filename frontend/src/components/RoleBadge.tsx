import type { DocumentRole } from '../types'

const LABELS: Record<DocumentRole, string> = { owner: 'Owner', editor: 'Can edit', viewer: 'View only' }

export function RoleBadge({ role }: { role: DocumentRole }) {
  return (
    <span className="shrink-0 rounded-sm bg-accent-soft px-2 py-0.5 text-xs font-medium whitespace-nowrap text-accent-strong">
      {LABELS[role]}
    </span>
  )
}
