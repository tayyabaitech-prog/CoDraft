import { EditorContent, useEditor } from '@tiptap/react'
import { ArrowLeft, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAutosave } from '../hooks/useAutosave'
import { usePageTitle } from '../hooks/usePageTitle'
import { useSaveBeforeLeaving } from '../hooks/useSaveBeforeLeaving'
import { editorExtensions } from '../lib/editorExtensions'
import type { DocumentDetail } from '../types'
import { Button } from './Button'
import { LeaveDialog } from './LeaveDialog'
import { RoleBadge } from './RoleBadge'
import { SaveIndicator } from './SaveIndicator'
import { SaveProblem } from './SaveProblem'
import { ShareDialog } from './ShareDialog'
import { TitleField } from './TitleField'
import { Toolbar } from './Toolbar'

interface DocumentEditorProps {
  document: DocumentDetail
  onReload: () => void
}

export function DocumentEditor({ document, onReload }: DocumentEditorProps) {
  const navigate = useNavigate()
  const canEdit = document.my_role !== 'viewer'
  const [title, setTitle] = useState(document.title)
  const { state: saveState, saverRef } = useAutosave(document.id, document.version)
  const [sharing, setSharing] = useState(false)
  const leaving = useSaveBeforeLeaving(saverRef)
  usePageTitle(title)

  const editor = useEditor({
    extensions: editorExtensions,
    content: document.content,
    editable: canEdit,
    autofocus: canEdit && isBlank(document),
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Document text' },
    },
    onUpdate: ({ editor, transaction }) => {
      // Setup also emits updates. Only a real change may start a save.
      if (transaction.docChanged) saverRef.current?.change({ content: editor.getJSON() })
    },
  })

  function changeTitle(next: string) {
    setTitle(next)
    saverRef.current?.change({ title: next })
  }

  function openCopy(copyId: string) {
    saverRef.current?.discard()
    void navigate(`/documents/${copyId}`)
  }

  function loadLatest() {
    saverRef.current?.discard()
    onReload()
  }

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-line bg-page">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 px-3 py-2 sm:px-6">
          <Link
            to="/"
            aria-label="Back to documents"
            className="grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-desk hover:text-ink"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <div className="min-w-0 flex-1">
            {canEdit ? (
              <TitleField
                initialTitle={document.title}
                onChange={changeTitle}
                onEnter={() => editor.commands.focus('start')}
              />
            ) : (
              <h1 className="truncate px-2 text-lg font-semibold">{title}</h1>
            )}
          </div>
          <div className="flex items-center gap-3 max-sm:order-last max-sm:w-full max-sm:pl-15">
            {canEdit && <SaveIndicator state={saveState} />}
            <RoleBadge role={document.my_role} />
          </div>
          {document.my_role === 'owner' && (
            <Button onClick={() => setSharing(true)}>
              <UserPlus size={16} aria-hidden="true" />
              Share
            </Button>
          )}
        </div>
        {canEdit && (
          <div className="border-t border-line px-2 py-1">
            <Toolbar editor={editor} />
          </div>
        )}
        <SaveProblem
          state={saveState}
          getMyVersion={() => ({ title, content: editor.getJSON() })}
          onCopied={openCopy}
          onLoadLatest={loadLatest}
        />
      </header>

      <main className="mx-auto max-w-[52rem] sm:px-6 sm:py-8">
        <EditorContent editor={editor} />
      </main>

      {sharing && <ShareDialog document={document} onClose={() => setSharing(false)} />}
      {leaving.mustDecide && <LeaveDialog onStay={leaving.stay} onLeave={leaving.leave} />}
    </>
  )
}

function isBlank(document: DocumentDetail): boolean {
  return !document.content.content?.some((block) => block.content)
}
