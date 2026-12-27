import { useEffect, useRef, useState } from 'react'
import { getDocument, saveDocument } from '../api'
import { Autosaver, INITIAL_SAVE_STATE } from '../lib/autosave'
import { getSession, subscribeToSession } from '../lib/session'

/** Connects an Autosaver to the page: tab closing, connection changes and logins. */
export function useAutosave(documentId: string, initialVersion: number) {
  const saverRef = useRef<Autosaver | null>(null)
  const [state, setState] = useState(INITIAL_SAVE_STATE)

  useEffect(() => {
    const saver = new Autosaver({
      version: initialVersion,
      save: (baseVersion, draft) => saveDocument(documentId, baseVersion, draft),
      loadLatest: () => getDocument(documentId),
      onStateChange: setState,
    })
    saverRef.current = saver

    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') void saver.flush()
    }
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!saver.hasUnsavedChanges()) return
      void saver.flush()
      event.preventDefault()
    }
    const retry = () => saver.retryNow()
    const stopListening = subscribeToSession(() => {
      if (getSession()?.expired === false) saver.resume()
    })

    document.addEventListener('visibilitychange', saveWhenHidden)
    window.addEventListener('beforeunload', warnBeforeUnload)
    window.addEventListener('online', retry)
    return () => {
      document.removeEventListener('visibilitychange', saveWhenHidden)
      window.removeEventListener('beforeunload', warnBeforeUnload)
      window.removeEventListener('online', retry)
      stopListening()
      saver.dispose()
    }
  }, [documentId, initialVersion])

  return { state, saverRef }
}
