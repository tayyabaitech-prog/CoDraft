import StarterKit from '@tiptap/starter-kit'

/**
 * Exactly the formatting the backend accepts (see backend/app/content.py). Anything else that is
 * pasted in becomes plain text. StarterKit already includes underline, undo and redo.
 */
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    link: false,
    strike: false,
    // It would add an empty paragraph on open, which would count as an edit.
    trailingNode: false,
  }),
]
