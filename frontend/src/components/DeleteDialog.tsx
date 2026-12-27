import { useState } from 'react'
import { ApiError, deleteDocument, errorMessage } from '../api'
import type { DocumentSummary } from '../types'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { ErrorNotice } from './Notice'

interface DeleteDialogProps {
  document: DocumentSummary
  onClose: () => void
  onDeleted: () => void
}

export function DeleteDialog({ document, onClose, onDeleted }: DeleteDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await deleteDocument(document.id)
      onDeleted()
    } catch (caught) {
      const alreadyGone = caught instanceof ApiError && caught.status === 404
      if (alreadyGone) return onDeleted()
      setError(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <Dialog title="Delete this document?" onClose={onClose}>
      <p className="mt-2 text-sm break-words text-muted">
        “{document.title}” will be deleted for you and everyone it is shared with. This can't be undone.
      </p>
      {error && (
        <div className="mt-4">
          <ErrorNotice>{error}</ErrorNotice>
        </div>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="quiet" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="danger" onClick={confirm} disabled={busy}>
          {busy ? 'Deleting...' : 'Delete document'}
        </Button>
      </div>
    </Dialog>
  )
}
