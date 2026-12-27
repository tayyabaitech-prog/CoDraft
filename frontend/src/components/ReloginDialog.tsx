import { useState, type FormEvent } from 'react'
import { errorMessage, login } from '../api'
import { endSession, startSession, type Session } from '../lib/session'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { ErrorNotice } from './Notice'
import { TextField } from './TextField'

/** Shown over the current page, so text that isn't saved yet survives the login. */
export function ReloginDialog({ session }: { session: Session }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { token, user } = await login(session.user.email, password)
      startSession(token, user)
    } catch (caught) {
      setError(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <Dialog title="Log in again to continue" onClose={() => undefined}>
      <p className="mt-2 text-sm text-muted">
        Your session has ended. The page behind this message is still open, and any unsaved text is
        still there.
      </p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <TextField label="Email" type="email" value={session.user.email} readOnly autoComplete="username" />
        <TextField
          label="Password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          autoFocus
          required
        />
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="quiet" onClick={endSession}>
            Log out and discard changes
          </Button>
          <Button variant="primary" type="submit" disabled={busy}>
            {busy ? 'Logging in...' : 'Log in'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
