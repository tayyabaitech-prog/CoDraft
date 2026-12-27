import type { SaveState, SaveStatus } from '../lib/autosave'

const LABELS: Record<SaveStatus, string> = {
  saved: 'Saved',
  unsaved: 'Unsaved changes',
  saving: 'Saving...',
  retrying: "Couldn't save, retrying",
  rejected: 'Not saved',
  'signed-out': 'Not saved, login needed',
  conflict: 'Conflict',
  'read-only': 'Not saved',
  'no-access': 'Not saved',
}

const ROUTINE: SaveStatus[] = ['saved', 'unsaved', 'saving']

export function SaveIndicator({ state }: { state: SaveState }) {
  const isRoutine = ROUTINE.includes(state.status)
  return (
    <span
      data-testid="save-status"
      className={`text-sm whitespace-nowrap ${isRoutine ? 'text-muted' : 'font-medium text-danger'}`}
    >
      {LABELS[state.status]}
    </span>
  )
}
