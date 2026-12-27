import type { JSONContent } from '@tiptap/react'

export type ShareRole = 'viewer' | 'editor'
export type DocumentRole = ShareRole | 'owner'

export interface User {
  id: string
  email: string
  name: string
}

export interface DocumentSummary {
  id: string
  title: string
  owner: User
  my_role: DocumentRole
  created_at: string
  updated_at: string
}

export interface DocumentDetail extends DocumentSummary {
  content: JSONContent
  version: number
}

export interface DocumentList {
  owned: DocumentSummary[]
  shared: DocumentSummary[]
}

export interface Share {
  user: User
  role: ShareRole
}

/** The parts of a document a user can change. */
export interface Draft {
  title?: string
  content?: JSONContent
}

export interface SaveResult {
  title: string
  version: number
  updated_at: string
}
