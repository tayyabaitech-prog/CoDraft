import type { DocumentDetail, DocumentList, Draft, SaveResult, Share, ShareRole, User } from '../types'
import { request } from './client'

export { ApiError, errorMessage } from './client'

export const login = (email: string, password: string) =>
  request<{ token: string; user: User }>('POST', '/auth/login', { email, password })

export const listDocuments = () => request<DocumentList>('GET', '/documents')

export const getDocument = (id: string) =>
  request<DocumentDetail>('GET', `/documents/${encodeURIComponent(id)}`)

export const createDocument = (draft: Draft = {}) =>
  request<DocumentDetail>('POST', '/documents', draft)

export const saveDocument = (id: string, baseVersion: number, draft: Draft) =>
  request<SaveResult>('PATCH', `/documents/${id}`, { base_version: baseVersion, ...draft })

export const deleteDocument = (id: string) => request<void>('DELETE', `/documents/${id}`)

export function importDocument(file: File) {
  const form = new FormData()
  form.append('file', file)
  return request<DocumentDetail>('POST', '/documents/import', form)
}

export const listShares = (id: string) => request<Share[]>('GET', `/documents/${id}/shares`)

export const shareDocument = (id: string, email: string, role: ShareRole) =>
  request<Share>('POST', `/documents/${id}/shares`, { email, role })

export const changeShareRole = (id: string, userId: string, role: ShareRole) =>
  request<Share>('PATCH', `/documents/${id}/shares/${userId}`, { role })

export const revokeShare = (id: string, userId: string) =>
  request<void>('DELETE', `/documents/${id}/shares/${userId}`)
