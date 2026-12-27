import type { JSONContent } from '@tiptap/react'
import { useState } from 'react'
import { createDocument, errorMessage } from '../api'
import type { SaveState, SaveStatus } from '../lib/autosave'
import { Button } from './Button'
import { Dialog } from './Dialog'

const MAX_TITLE_LENGTH = 200
const COPY_SUFFIX = ' (my copy)'

type ProblemStatus = Exclude<SaveStatus, 'saved' | 'unsaved' | 'saving' | 'signed-out'>

const TITLES: Record<ProblemStatus, string> = {
  retrying: "Your changes aren't saved yet",
  rejected: "This version can't be saved",
  conflict: 'This document was changed somewhere else',
  'read-only': 'You can no longer edit this document',
  'no-access': 'You no longer have access to this document',
}

const ADVICE: Record<ProblemStatus, string> = {
  retrying: 'Keep this tab open. They will be sent as soon as CoDraft can be reached.',
  rejected: 'Your text is still here. Saving starts again after your next change.',
  conflict:
    'Saving has stopped so that nobody loses work. Your text is still here. Save it as a new document, or load the latest version instead.',
  'read-only':
    'The owner changed your access to view only. Your unsaved text is still here, and you can keep it as a new document.',
  'no-access':
    'It was deleted, or it is no longer shared with you. Your text is still here, and you can keep it as a new document.',
}

interface SaveProblemProps {
  state: SaveState
  getMyVersion: () => { title: string; content: JSONContent }
  onCopied: (documentId: string) => void
  onLoadLatest: () => void
}

export function SaveProblem({ state, getMyVersion, onCopied, onLoadLatest }: SaveProblemProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const status = state.status
  if (!isProblem(status)) return null

  async function saveCopy() {
    setBusy(true)
    setError('')
    try {
      const { title, content } = getMyVersion()
      const copyTitle = title.slice(0, MAX_TITLE_LENGTH - COPY_SUFFIX.length) + COPY_SUFFIX
      onCopied((await createDocument({ title: copyTitle, content })).id)
    } catch (caught) {
      setError(errorMessage(caught))
      setConfirming(false)
      setBusy(false)
    }
  }

  const copyButton = (
    <Button variant="primary" onClick={saveCopy} disabled={busy}>
      {busy ? 'Saving a copy...' : 'Save mine as a new document'}
    </Button>
  )

  return (
    <div role="alert" className="border-t border-line bg-danger-soft px-4 py-3">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-64 flex-1 text-sm">
          <p className="font-semibold text-danger">{TITLES[status]}</p>
          <p className="mt-0.5">
            {status === 'rejected' && `${state.message} `}
            {ADVICE[status]}
          </p>
          {error && <p className="mt-1 font-medium text-danger">{error}</p>}
        </div>
        {isFinal(status) && (
          <div className="flex flex-wrap gap-2">
            {copyButton}
            {status !== 'no-access' && (
              <Button onClick={() => setConfirming(true)} disabled={busy}>
                Load latest version
              </Button>
            )}
          </div>
        )}
      </div>
      {confirming && (
        <Dialog title="Replace your text with the latest version?" onClose={() => setConfirming(false)}>
          <p className="mt-2 text-sm text-muted">
            Changes you made that aren't saved will be lost. To keep them, save them as a new document
            instead.
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="quiet" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={onLoadLatest} disabled={busy}>
              Replace my text
            </Button>
            {copyButton}
          </div>
        </Dialog>
      )}
    </div>
  )
}

function isProblem(status: SaveStatus): status is ProblemStatus {
  return status in TITLES
}

function isFinal(status: ProblemStatus): boolean {
  return status === 'conflict' || status === 'read-only' || status === 'no-access'
}
