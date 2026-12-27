import type { Draft } from '../types'

/** Whether a stored document holds exactly what a draft tried to save. */
export function isSameDraft(draft: Draft, stored: Required<Draft>): boolean {
  const sameTitle = draft.title === undefined || cleanTitle(draft.title) === stored.title
  const sameContent =
    draft.content === undefined || canonical(draft.content) === canonical(stored.content)
  return sameTitle && sameContent
}

/** The server tidies titles in the same way. */
function cleanTitle(title: string): string {
  return title.trim().replace(/\s+/g, ' ')
}

/** Postgres does not keep the order of JSON keys, so sort them before comparing. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, part) =>
    part && typeof part === 'object' && !Array.isArray(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
      : part,
  )
}
