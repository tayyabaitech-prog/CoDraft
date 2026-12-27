import { Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { createDocument, errorMessage, importDocument, listDocuments } from '../api'
import { AppHeader } from '../components/AppHeader'
import { Button } from '../components/Button'
import { DeleteDialog } from '../components/DeleteDialog'
import { DocumentRow } from '../components/DocumentRow'
import { ImportButton } from '../components/ImportButton'
import { ErrorNotice, Loading } from '../components/Notice'
import { useLoad } from '../hooks/useLoad'
import { usePageTitle } from '../hooks/usePageTitle'
import { useSession } from '../lib/session'
import type { DocumentDetail, DocumentSummary } from '../types'

export function DashboardPage() {
  usePageTitle('Documents')
  const user = useSession()?.user
  const navigate = useNavigate()
  const { state, reload } = useLoad(listDocuments)
  const [pending, setPending] = useState<'create' | 'import' | null>(null)
  const [error, setError] = useState('')
  const [toDelete, setToDelete] = useState<DocumentSummary | null>(null)

  async function openNew(action: 'create' | 'import', make: () => Promise<DocumentDetail>) {
    setPending(action)
    setError('')
    try {
      const { id } = await make()
      await navigate(`/documents/${id}`)
    } catch (caught) {
      setError(errorMessage(caught))
      setPending(null)
    }
  }

  return (
    <>
      {user && <AppHeader user={user} />}
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="text-2xl font-semibold">Documents</h1>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            disabled={pending !== null}
            onClick={() => openNew('create', () => createDocument())}
          >
            <Plus size={16} aria-hidden="true" />
            {pending === 'create' ? 'Creating...' : 'New document'}
          </Button>
          <ImportButton
            busy={pending === 'import'}
            disabled={pending !== null}
            onFile={(file) => openNew('import', () => importDocument(file))}
            onReject={setError}
          />
        </div>
        {error && (
          <div className="mt-4">
            <ErrorNotice>{error}</ErrorNotice>
          </div>
        )}

        {state.status === 'loading' && <Loading>Loading your documents...</Loading>}
        {state.status === 'error' && (
          <div className="mt-8">
            <ErrorNotice action={<Button onClick={reload}>Try again</Button>}>
              {errorMessage(state.error)}
            </ErrorNotice>
          </div>
        )}
        {state.status === 'ready' && (
          <>
            <Section
              title="Owned by me"
              empty="You have no documents yet. Start a new one or import a file."
            >
              {state.data.owned.map((document) => (
                <DocumentRow key={document.id} document={document} onDelete={setToDelete} />
              ))}
            </Section>
            <Section
              title="Shared with me"
              empty="Nothing has been shared with you yet. Documents appear here when someone shares them."
            >
              {state.data.shared.map((document) => (
                <DocumentRow key={document.id} document={document} />
              ))}
            </Section>
          </>
        )}
      </main>
      {toDelete && (
        <DeleteDialog
          document={toDelete}
          onClose={() => setToDelete(null)}
          onDeleted={() => {
            setToDelete(null)
            reload()
          }}
        />
      )}
    </>
  )
}

function Section({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <section className="mt-9">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children.length > 0 ? (
        <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-page">
          {children}
        </ul>
      ) : (
        <p className="border-t border-line py-4 text-sm text-muted">{empty}</p>
      )}
    </section>
  )
}
