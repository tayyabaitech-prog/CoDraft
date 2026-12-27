import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { errorMessage, login } from '../api'
import { Button } from '../components/Button'
import { ErrorNotice } from '../components/Notice'
import { TextField } from '../components/TextField'
import { Wordmark } from '../components/Wordmark'
import { usePageTitle } from '../hooks/usePageTitle'
import { startSession, useSession } from '../lib/session'

const DEMO_PASSWORD = 'demo1234'
const DEMO_USERS = [
  { name: 'Alice', email: 'alice@demo.com', role: 'Owns the sample document' },
  { name: 'Bob', email: 'bob@demo.com', role: 'Can edit it' },
  { name: 'Carol', email: 'carol@demo.com', role: 'Can only view it' },
]

export function LoginPage() {
  usePageTitle('Log in')
  const session = useSession()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to={location.state?.from ?? '/'} replace />

  async function logIn(asEmail: string, withPassword: string) {
    setBusy(true)
    setError('')
    try {
      const { token, user } = await login(asEmail, withPassword)
      startSession(token, user)
    } catch (caught) {
      setError(errorMessage(caught))
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void logIn(email, password)
  }

  return (
    <main className="mx-auto min-h-dvh max-w-3xl bg-page px-6 py-10 sm:my-12 sm:min-h-0 sm:px-16 sm:py-14 sm:shadow-sm">
      <Wordmark />
      <h1 className="mt-10 max-w-md font-page text-4xl leading-tight font-bold text-balance">
        Write together, without the clutter.
      </h1>

      <div className="mt-10 grid gap-12 sm:grid-cols-2">
        <section aria-labelledby="demo-heading">
          <h2 id="demo-heading" className="font-semibold">
            Try a demo account
          </h2>
          <p className="mt-1 text-sm text-muted">
            Open a second tab to be two people at once. Each tab has its own login.
          </p>
          <ul className="mt-4 space-y-2">
            {DEMO_USERS.map((user) => (
              <li key={user.email}>
                <Button
                  className="w-full flex-col items-start! gap-0! py-2"
                  disabled={busy}
                  onClick={() => logIn(user.email, DEMO_PASSWORD)}
                >
                  <span>Continue as {user.name}</span>
                  <span className="font-normal text-muted">{user.role}</span>
                </Button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="login-heading">
          <h2 id="login-heading" className="font-semibold">
            Log in with email
          </h2>
          <form onSubmit={submit} className="mt-4 space-y-4">
            <TextField
              label="Email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
            />
            <TextField
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
            <Button variant="primary" type="submit" className="w-full" disabled={busy}>
              {busy ? 'Logging in...' : 'Log in'}
            </Button>
          </form>
        </section>
      </div>
      {error && (
        <div className="mt-6">
          <ErrorNotice>{error}</ErrorNotice>
        </div>
      )}
    </main>
  )
}
