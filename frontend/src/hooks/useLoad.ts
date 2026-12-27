import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../api'
import { getSession, subscribeToSession } from '../lib/session'

type LoadState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: unknown }

/** Loads data when the component appears. `load` must keep the same identity between renders. */
export function useLoad<T>(load: () => Promise<T>) {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    load().then(
      (data) => current && setState({ status: 'ready', data }),
      (error: unknown) => current && setState({ status: 'error', error }),
    )
    return () => {
      current = false
    }
  }, [load, attempt])

  const reload = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }, [])

  // Try again by itself once the user has logged back in.
  const needsLogin =
    state.status === 'error' && state.error instanceof ApiError && state.error.status === 401
  useEffect(() => {
    if (!needsLogin) return
    return subscribeToSession(() => {
      if (getSession()?.expired === false) reload()
    })
  }, [needsLogin, reload])

  return { state, reload }
}
