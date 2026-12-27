import { ApiError } from '../api/client'
import type { Draft } from '../types'
import { isSameDraft } from './draft'

export type SaveStatus =
  | 'saved'
  | 'unsaved'
  | 'saving'
  | 'retrying' // network or server trouble, tries again by itself
  | 'rejected' // the server refused this content, tries again after the next edit
  | 'signed-out' // waits for a new login
  | 'conflict' // stopped for good
  | 'read-only' // stopped for good
  | 'no-access' // stopped for good

export interface SaveState {
  status: SaveStatus
  /** Explains the problem when there is one. */
  message: string
}

interface AutosaverOptions {
  version: number
  save: (baseVersion: number, draft: Draft) => Promise<{ version: number }>
  loadLatest: () => Promise<Required<Draft> & { version: number }>
  onStateChange: (state: SaveState) => void
}

export const SAVE_DELAY_MS = 1_000
/** Saves at least this often while somebody types without pausing. */
export const MAX_WAIT_MS = 5_000
export const RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 30_000]

export const INITIAL_SAVE_STATE: SaveState = { status: 'saved', message: '' }

/**
 * The single save pipeline for one open document. Title and content share it, and only one
 * request is ever in flight, so every save is based on the version returned by the one before.
 */
export class Autosaver {
  private readonly options: AutosaverOptions
  private version: number
  private state = INITIAL_SAVE_STATE
  private pending: Draft = {}
  /** Sent without getting an answer, so the server may or may not have stored them. */
  private unconfirmed: Draft[] = []
  private waitingSince = 0
  private inFlight: Promise<void> | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private failures = 0
  private disposed = false

  constructor(options: AutosaverOptions) {
    this.options = options
    this.version = options.version
  }

  /** Edits that are not in flight and not saved. */
  get pendingDraft(): Draft {
    return this.pending
  }

  hasUnsavedChanges(): boolean {
    return this.inFlight !== null || this.hasPending()
  }

  change(draft: Draft): void {
    if (!this.hasPending()) this.waitingSince = Date.now()
    this.pending = { ...this.pending, ...draft }
    // A running request, a planned retry or a new login will pick these edits up.
    if (this.inFlight || this.isStopped() || this.state.status === 'retrying') return
    this.setState('unsaved')
    this.scheduleSave()
  }

  /** Save now. Resolves to true once everything is stored, or false if that failed. */
  async flush(): Promise<boolean> {
    while (this.hasUnsavedChanges() && !this.isStopped()) {
      if (!this.inFlight) this.send()
      await this.inFlight
      if (this.failures > 0) return false
    }
    return !this.hasUnsavedChanges()
  }

  /** Call when the connection is back. */
  retryNow(): void {
    if (this.state.status === 'retrying') this.send()
  }

  /** Call after the user has logged in again. */
  resume(): void {
    if (this.state.status !== 'signed-out') return
    this.setState('unsaved')
    this.send()
  }

  /** Forget unsaved edits. Only for when the user chose to, or saved them somewhere else. */
  discard(): void {
    this.pending = {}
    this.dispose()
  }

  /** Stop for good, after one last attempt to save what is pending. */
  dispose(): void {
    this.disposed = true
    clearTimeout(this.timer)
    if (this.hasPending() && !this.isStopped()) this.send()
  }

  private hasPending(): boolean {
    return Object.keys(this.pending).length > 0
  }

  private isStopped(): boolean {
    return ['conflict', 'read-only', 'no-access', 'signed-out'].includes(this.state.status)
  }

  private setState(status: SaveStatus, message = ''): void {
    this.state = { status, message }
    if (!this.disposed) this.options.onStateChange(this.state)
  }

  private scheduleSave(): void {
    const deadline = this.waitingSince + MAX_WAIT_MS - Date.now()
    this.sendAfter(Math.max(0, Math.min(SAVE_DELAY_MS, deadline)))
  }

  private sendAfter(delay: number): void {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.send(), delay)
  }

  private send(): void {
    clearTimeout(this.timer)
    if (this.inFlight || !this.hasPending()) return
    const draft = this.pending
    this.pending = {}
    this.setState('saving')
    this.inFlight = this.save(draft).then(
      ({ version }) => this.handleSaved(version),
      (error: unknown) => this.handleFailure(error, draft),
    )
  }

  private async save(draft: Draft): Promise<{ version: number }> {
    try {
      return await this.options.save(this.version, draft)
    } catch (error) {
      const status = statusAfter(error)
      if (status === 'retrying') this.unconfirmed.push(draft)
      if (status !== 'conflict' || !(await this.adoptOwnSave())) throw error
      return this.save(draft)
    }
  }

  /** A conflict can be our own earlier save whose answer got lost. If so, continue from it. */
  private async adoptOwnSave(): Promise<boolean> {
    if (this.unconfirmed.length === 0) return false
    const latest = await this.options.loadLatest()
    const isOurs =
      latest.version === this.version + 1 &&
      this.unconfirmed.some((draft) => isSameDraft(draft, latest))
    if (isOurs) {
      this.version = latest.version
      this.unconfirmed = []
    }
    return isOurs
  }

  private handleSaved(version: number): void {
    this.inFlight = null
    this.version = version
    this.unconfirmed = []
    this.failures = 0
    if (!this.hasPending()) return this.setState('saved')
    if (this.disposed) return this.send()
    this.setState('unsaved')
    this.waitingSince = Date.now()
    this.scheduleSave()
  }

  private handleFailure(error: unknown, draft: Draft): void {
    this.inFlight = null
    this.failures += 1
    // Edits made during the request are newer, so they win over the ones that failed.
    this.pending = { ...draft, ...this.pending }

    const status = statusAfter(error)
    this.setState(status, error instanceof Error ? error.message : '')
    if (status === 'retrying' && !this.disposed) {
      this.sendAfter(RETRY_DELAYS_MS[Math.min(this.failures, RETRY_DELAYS_MS.length) - 1])
    }
  }
}

function statusAfter(error: unknown): SaveStatus {
  const code = error instanceof ApiError ? error.status : 0
  if (code === 401) return 'signed-out'
  if (code === 403) return 'read-only'
  if (code === 404) return 'no-access'
  if (code === 409) return 'conflict'
  const isTemporary = code === 0 || code === 408 || code === 429 || code >= 500
  return isTemporary ? 'retrying' : 'rejected'
}
