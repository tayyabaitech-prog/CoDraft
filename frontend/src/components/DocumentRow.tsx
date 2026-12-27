import { Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { formatEdited } from '../lib/format'
import type { DocumentSummary } from '../types'
import { RoleBadge } from './RoleBadge'

interface DocumentRowProps {
  document: DocumentSummary
  onDelete?: (document: DocumentSummary) => void
}

export function DocumentRow({ document, onDelete }: DocumentRowProps) {
  const isOwner = document.my_role === 'owner'
  return (
    <li className="relative flex items-center gap-3 px-4 py-3 hover:bg-desk/60">
      <div className="min-w-0 flex-1">
        {/* The link covers the whole row; the delete button sits above it. */}
        <Link
          to={`/documents/${document.id}`}
          className="block truncate font-medium after:absolute after:inset-0"
        >
          {document.title}
        </Link>
        <p className="mt-0.5 truncate text-sm text-muted">
          {!isOwner && `${document.owner.name}'s document. `}
          {formatEdited(document.updated_at)}
        </p>
      </div>
      {!isOwner && <RoleBadge role={document.my_role} />}
      {onDelete && (
        <button
          type="button"
          aria-label={`Delete ${document.title}`}
          onClick={() => onDelete(document)}
          className="relative grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 size={18} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}
