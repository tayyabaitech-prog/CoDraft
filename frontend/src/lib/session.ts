import { useSyncExternalStore } from 'react'
import type { User } from '../types'

export interface Session {
  token: string
  user: User
  /** The server no longer accepts the token. The page stays open so no text is lost. */
  expired: boolean
}

// sessionStorage is separate for each tab, so two tabs can be two different users.
const STORAGE_KEY = 'codraft.session'

let current: Session | null = readStored()
const listeners = new Set<() => void>()

function readStored(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null')
  } catch {
    return null
  }
}

function update(session: Session | null): void {
  current = session
  if (session) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  else sessionStorage.removeItem(STORAGE_KEY)
  listeners.forEach((notify) => notify())
}

export function subscribeToSession(notify: () => void): () => void {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export function getSession(): Session | null {
  return current
}

export function startSession(token: string, user: User): void {
  update({ token, user, expired: false })
}

export function endSession(): void {
  update(null)
}

/** Ignores late answers to requests sent before a newer login. */
export function expireSession(token: string): void {
  if (current?.token === token) update({ ...current, expired: true })
}

export function useSession(): Session | null {
  return useSyncExternalStore(subscribeToSession, getSession)
}
