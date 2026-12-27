import { useCallback } from 'react'
import { useParams } from 'react-router'
import { ApiError, errorMessage, getDocument } from '../api'
import { Button } from '../components/Button'
import { ButtonLink } from '../components/ButtonLink'
import { DocumentEditor } from '../components/DocumentEditor'
import { Loading } from '../components/Notice'
import { useLoad } from '../hooks/useLoad'
import { MessagePage } from './MessagePage'

export function EditorPage() {
  const { documentId = '' } = useParams()
  // The key gives every document its own editor, undo history and save pipeline.
  return <LoadedDocument key={documentId} documentId={documentId} />
}

function LoadedDocument({ documentId }: { documentId: string }) {
  const load = useCallback(() => getDocument(documentId), [documentId])
  const { state, reload } = useLoad(load)

  if (state.status === 'ready') return <DocumentEditor document={state.data} onReload={reload} />
  if (state.status === 'loading') {
    return (
      <main className="mx-auto max-w-4xl px-6">
        <Loading>Opening the document...</Loading>
      </main>
    )
  }
  if (state.error instanceof ApiError && state.error.status === 404) {
    return (
      <MessagePage
        title="You can't open this document"
        action={<ButtonLink to="/">Go to your documents</ButtonLink>}
      >
        It doesn't exist, or it isn't shared with you. Ask the owner to share it with your email
        address.
      </MessagePage>
    )
  }
  return (
    <MessagePage title="The document didn't open" action={<Button onClick={reload}>Try again</Button>}>
      {errorMessage(state.error)}
    </MessagePage>
  )
}
