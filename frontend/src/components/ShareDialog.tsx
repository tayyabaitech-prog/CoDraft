import { X } from 'lucide-react'
import { useCallback, useState, type FormEvent } from 'react'
import {
  ApiError,
  changeShareRole,
  errorMessage,
  listShares,
  revokeShare,
  shareDocument,
} from '../api'
import { useLoad } from '../hooks/useLoad'
import type { DocumentDetail, Share, ShareRole } from '../types'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { ErrorNotice, Loading } from './Notice'
import { RoleSelect } from './RoleSelect'
import { TextField } from './TextField'

const ROLE_TEXT: Record<ShareRole, string> = { viewer: 'view', editor: 'edit' }

export function ShareDialog({ document, onClose }: { document: DocumentDetail; onClose: () => void }) {
  const load = useCallback(() => listShares(document.id), [document.id])
  const { state, reload } = useLoad(load)

  return (
    <Dialog title="Share this document" onClose={onClose}>
      {state.status === 'loading' && <Loading>Loading who has access...</Loading>}
      {state.status === 'error' && (
        <div className="mt-4">
          <ErrorNotice action={<Button onClick={reload}>Try again</Button>}>
            {errorMessage(state.error)}
          </ErrorNotice>
        </div>
      )}
      {state.status === 'ready' && <ShareManager document={document} initialShares={state.data} />}
      <div className="mt-6 flex justify-end">
        <Button onClick={onClose}>Done</Button>
      </div>
    </Dialog>
  )
}

interface ShareManagerProps {
  document: DocumentDetail
  initialShares: Share[]
}

function ShareManager({ document, initialShares }: ShareManagerProps) {
  const [shares, setShares] = useState(initialShares)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<ShareRole>('viewer')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function run(action: () => Promise<string>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      setMessage(await action())
    } catch (caught) {
      setError(errorMessage(caught))
    }
    setBusy(false)
  }

  function store(share: Share) {
    setShares((current) => {
      const isKnown = current.some(({ user }) => user.id === share.user.id)
      if (!isKnown) return [...current, share]
      return current.map((existing) => (existing.user.id === share.user.id ? share : existing))
    })
  }

  function drop(userId: string) {
    setShares((current) => current.filter(({ user }) => user.id !== userId))
  }

  function add(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      const share = await shareDocument(document.id, email, role)
      store(share)
      setEmail('')
      return `${share.user.name} can now ${ROLE_TEXT[share.role]} this document.`
    })
  }

  function changeRole({ user }: Share, nextRole: ShareRole) {
    void run(async () => {
      store(await changeShareRole(document.id, user.id, nextRole))
      return `${user.name} can now ${ROLE_TEXT[nextRole]} this document.`
    })
  }

  function remove({ user }: Share) {
    void run(async () => {
      try {
        await revokeShare(document.id, user.id)
      } catch (caught) {
        // Already removed in another tab, which is what was asked for.
        if (!(caught instanceof ApiError) || caught.code !== 'share_not_found') throw caught
      }
      drop(user.id)
      return `${user.name} no longer has access.`
    })
  }

  return (
    <>
      <form onSubmit={add} className="mt-5 flex flex-wrap items-end gap-2">
        <TextField
          label="Email address"
          type="email"
          className="min-w-48 flex-1"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="bob@demo.com"
          autoComplete="off"
          autoFocus
          required
        />
        <RoleSelect aria-label="Role" value={role} onChange={setRole} disabled={busy} />
        <Button variant="primary" type="submit" disabled={busy}>
          Share
        </Button>
      </form>
      <div className="mt-3 min-h-11">
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <p role="status" className="text-sm text-muted">
          {message}
        </p>
      </div>

      <h3 className="mt-3 text-sm font-semibold">People with access</h3>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        <li className="flex min-h-14 items-center justify-between gap-3 py-2">
          <Person name={`${document.owner.name} (you)`} email={document.owner.email} />
          <span className="text-sm text-muted">Owner</span>
        </li>
        {shares.map((share) => (
          <li key={share.user.id} className="flex min-h-14 items-center gap-2 py-2">
            <Person name={share.user.name} email={share.user.email} />
            <RoleSelect
              aria-label={`Role for ${share.user.name}`}
              value={share.role}
              onChange={(nextRole) => changeRole(share, nextRole)}
              disabled={busy}
            />
            <button
              type="button"
              aria-label={`Remove ${share.user.name}`}
              onClick={() => remove(share)}
              disabled={busy}
              className="grid size-10 shrink-0 place-items-center rounded-md text-muted enabled:hover:bg-danger-soft enabled:hover:text-danger disabled:opacity-55"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {shares.length === 0 && (
        <p className="mt-3 text-sm text-muted">Only you can open this document so far.</p>
      )}
    </>
  )
}

function Person({ name, email }: { name: string; email: string }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-medium">{name}</p>
      <p className="truncate text-sm text-muted">{email}</p>
    </div>
  )
}
