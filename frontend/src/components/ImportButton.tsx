import { Upload } from 'lucide-react'
import { useRef, type ChangeEvent } from 'react'
import { Button } from './Button'

const EXTENSIONS = ['.txt', '.md', '.docx']
const MAX_BYTES = 2 * 1024 * 1024

interface ImportButtonProps {
  busy: boolean
  disabled: boolean
  onFile: (file: File) => void
  onReject: (message: string) => void
}

/** Checks the file early for a quick answer. The server checks everything again. */
function problemWith(file: File): string | null {
  const name = file.name.toLowerCase()
  if (!EXTENSIONS.some((extension) => name.endsWith(extension))) {
    return `“${file.name}” can't be imported. Use a .txt, .md or .docx file.`
  }
  if (file.size > MAX_BYTES) return `“${file.name}” is larger than 2 MB. Choose a smaller file.`
  if (file.size === 0) return `“${file.name}” is empty.`
  return null
}

export function ImportButton({ busy, disabled, onFile, onReject }: ImportButtonProps) {
  const input = useRef<HTMLInputElement>(null)

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Cleared so that choosing the same file again still triggers a change.
    event.target.value = ''
    if (!file) return
    const problem = problemWith(file)
    if (problem) onReject(problem)
    else onFile(file)
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept={EXTENSIONS.join(',')}
        onChange={choose}
        className="hidden"
        aria-label="File to import"
      />
      <Button
        disabled={disabled}
        aria-describedby="import-hint"
        onClick={() => input.current?.click()}
      >
        <Upload size={16} aria-hidden="true" />
        {busy ? 'Importing...' : 'Import file'}
      </Button>
      <p id="import-hint" className="text-sm text-muted">
        Supports .txt, .md, .docx up to 2 MB
      </p>
    </>
  )
}
