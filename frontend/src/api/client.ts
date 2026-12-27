import { expireSession, getSession } from '../lib/session'

const TIMEOUT_MS = 30_000
// Browsers refuse larger keepalive requests.
const MAX_KEEPALIVE_BYTES = 60_000

export class ApiError extends Error {
  /** 0 means the server could not be reached. */
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.'
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getSession()?.token
  const headers = new Headers()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const isForm = body instanceof FormData
  const payload = isForm || body === undefined ? body : JSON.stringify(body)
  if (typeof payload === 'string') headers.set('Content-Type', 'application/json')

  const response = await send(path, { method, headers, body: payload, keepalive: fitsKeepalive(payload) })
  if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T

  if (response.status === 401 && token) expireSession(token)
  throw await readError(response)
}

async function send(path: string, options: RequestInit): Promise<Response> {
  try {
    return await fetch(`/api${path}`, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch {
    throw new ApiError(0, 'offline', "We can't reach CoDraft. Check your connection and try again.")
  }
}

/** Keepalive lets a last small save finish while the tab is closing. */
function fitsKeepalive(payload: FormData | string | undefined): boolean {
  return typeof payload === 'string' && new Blob([payload]).size <= MAX_KEEPALIVE_BYTES
}

async function readError(response: Response): Promise<ApiError> {
  try {
    const { error } = await response.json()
    return new ApiError(response.status, error.code, error.message)
  } catch {
    // A proxy in front of the app can answer with something other than our JSON.
    return new ApiError(response.status, 'unavailable', 'CoDraft is not responding. Try again in a moment.')
  }
}
