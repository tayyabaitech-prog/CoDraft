import { useEffect, useState, type RefObject } from 'react'
import { useBlocker } from 'react-router'
import type { Autosaver } from '../lib/autosave'

/** Holds back navigation inside the app until everything is saved, or the user decides to leave. */
export function useSaveBeforeLeaving(saverRef: RefObject<Autosaver | null>) {
  const blocker = useBlocker(() => saverRef.current?.hasUnsavedChanges() ?? false)
  const [saveFailed, setSaveFailed] = useState(false)

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void saverRef.current?.flush().then((saved) => (saved ? blocker.proceed() : setSaveFailed(true)))
  }, [blocker, saverRef])

  return {
    mustDecide: saveFailed && blocker.state === 'blocked',
    stay: () => {
      setSaveFailed(false)
      blocker.reset?.()
    },
    leave: () => {
      saverRef.current?.discard()
      blocker.proceed?.()
    },
  }
}
