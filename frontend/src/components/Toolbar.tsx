import { useEditorState, type ChainedCommands, type Editor } from '@tiptap/react'
import {
  Bold,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Underline,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import type { KeyboardEvent } from 'react'

interface Tool {
  label: string
  icon: LucideIcon
  /** Keys after Ctrl (or Command on a Mac). */
  keys: string[]
  run: (chain: ChainedCommands) => ChainedCommands
  isActive?: (editor: Editor) => boolean
  isEnabled?: (editor: Editor) => boolean
}

const headingTool = (level: 1 | 2 | 3, icon: LucideIcon): Tool => ({
  label: `Heading ${level}`,
  icon,
  keys: ['Alt', String(level)],
  run: (chain) => chain.toggleHeading({ level }),
  isActive: (editor) => editor.isActive('heading', { level }),
})

const GROUPS: Tool[][] = [
  [
    {
      label: 'Undo',
      icon: Undo2,
      keys: ['Z'],
      run: (chain) => chain.undo(),
      isEnabled: (editor) => editor.can().undo(),
    },
    {
      label: 'Redo',
      icon: Redo2,
      keys: ['Shift', 'Z'],
      run: (chain) => chain.redo(),
      isEnabled: (editor) => editor.can().redo(),
    },
  ],
  [headingTool(1, Heading1), headingTool(2, Heading2), headingTool(3, Heading3)],
  [
    {
      label: 'Bold',
      icon: Bold,
      keys: ['B'],
      run: (chain) => chain.toggleBold(),
      isActive: (editor) => editor.isActive('bold'),
    },
    {
      label: 'Italic',
      icon: Italic,
      keys: ['I'],
      run: (chain) => chain.toggleItalic(),
      isActive: (editor) => editor.isActive('italic'),
    },
    {
      label: 'Underline',
      icon: Underline,
      keys: ['U'],
      run: (chain) => chain.toggleUnderline(),
      isActive: (editor) => editor.isActive('underline'),
    },
  ],
  [
    {
      label: 'Bulleted list',
      icon: List,
      keys: ['Shift', '8'],
      run: (chain) => chain.toggleBulletList(),
      isActive: (editor) => editor.isActive('bulletList'),
    },
    {
      label: 'Numbered list',
      icon: ListOrdered,
      keys: ['Shift', '7'],
      run: (chain) => chain.toggleOrderedList(),
      isActive: (editor) => editor.isActive('orderedList'),
    },
  ],
]

const MODIFIER = /Mac|iPhone|iPad/.test(navigator.userAgent) ? 'Cmd' : 'Ctrl'

export function Toolbar({ editor }: { editor: Editor }) {
  // The editor doesn't re-render React on every change, so subscribe to just these values.
  const states = useEditorState({
    editor,
    selector: ({ editor }) =>
      Object.fromEntries(
        GROUPS.flat().map((tool) => [
          tool.label,
          { active: tool.isActive?.(editor), enabled: tool.isEnabled?.(editor) ?? true },
        ]),
      ),
  })

  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      onKeyDown={moveBetweenButtons}
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1"
    >
      {GROUPS.map((tools) => (
        <div key={tools[0].label} className="flex gap-0.5">
          {tools.map((tool) => (
            <button
              key={tool.label}
              type="button"
              aria-label={tool.label}
              aria-pressed={states[tool.label].active}
              data-tooltip={`${tool.label} (${[MODIFIER, ...tool.keys].join('+')})`}
              // aria-disabled keeps keyboard focus here when the last undo step is used up.
              aria-disabled={!states[tool.label].enabled}
              // Pressing the mouse would otherwise move focus and drop the text selection.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => states[tool.label].enabled && tool.run(editor.chain().focus()).run()}
              className="tooltip grid size-9 place-items-center rounded-md text-muted hover:bg-desk hover:text-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-pressed:bg-accent-soft aria-pressed:text-accent-strong"
            >
              <tool.icon size={18} aria-hidden="true" />
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

function moveBetweenButtons(event: KeyboardEvent<HTMLDivElement>) {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
  if (!step) return
  const buttons = [...event.currentTarget.querySelectorAll('button')]
  const index = buttons.findIndex((button) => button === document.activeElement)
  buttons.at((index + step) % buttons.length)?.focus()
}
