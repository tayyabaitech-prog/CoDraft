import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { Draft } from '../types'
import { Autosaver, MAX_WAIT_MS, RETRY_DELAYS_MS, SAVE_DELAY_MS, type SaveState } from './autosave'

interface Request {
  baseVersion: number
  draft: Draft
  succeed: () => Promise<void>
  fail: (status: number) => Promise<void>
}

function text(value: string): Draft {
  return { content: { type: 'doc', content: [{ type: 'text', text: value }] } }
}

const EMPTY = { content: { type: 'doc' } }

/** An autosaver connected to a fake server whose answers the test controls. */
function setUp(version = 1, latest = { version: 99, title: 'Theirs', ...EMPTY }) {
  const requests: Request[] = []
  const states: SaveState[] = []
  const saver = new Autosaver({
    version,
    onStateChange: (state) => states.push(state),
    loadLatest: () => Promise.resolve(latest),
    save: (baseVersion, draft) =>
      new Promise((resolve, reject) => {
        requests.push({
          baseVersion,
          draft,
          succeed: async () => {
            resolve({ version: baseVersion + 1 })
            await vi.advanceTimersByTimeAsync(0)
          },
          fail: async (status) => {
            reject(new ApiError(status, 'test', `failed with ${status}`))
            await vi.advanceTimersByTimeAsync(0)
          },
        })
      }),
  })
  return { saver, requests, status: () => states.at(-1)?.status }
}

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const A_LONG_TIME = 10 * 60_000

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('saving', () => {
  it('does nothing until something changes', async () => {
    const { saver, requests } = setUp()
    await wait(A_LONG_TIME)
    expect(await saver.flush()).toBe(true)
    saver.dispose()
    expect(requests).toHaveLength(0)
  })

  it('sends title and content together after a pause', async () => {
    const { saver, requests, status } = setUp(7)
    saver.change({ title: 'New' })
    await wait(SAVE_DELAY_MS - 1)
    saver.change(text('a'))
    await wait(SAVE_DELAY_MS - 1)
    expect(requests).toHaveLength(0)
    await wait(1)
    expect(requests).toMatchObject([{ baseVersion: 7, draft: { title: 'New', ...text('a') } }])
    expect(status()).toBe('saving')
    await requests[0].succeed()
    expect(status()).toBe('saved')
    expect(saver.hasUnsavedChanges()).toBe(false)
  })

  it('saves during long typing without a pause', async () => {
    const { saver, requests } = setUp()
    for (let time = 0; time < MAX_WAIT_MS; time += 500) {
      saver.change(text(`typed ${time}`))
      await wait(500)
    }
    expect(requests).toHaveLength(1)
  })

  it('keeps one request in flight and sends later edits with the new version', async () => {
    const { saver, requests, status } = setUp()
    saver.change(text('first'))
    await wait(SAVE_DELAY_MS)
    saver.change(text('second'))
    saver.change(text('third'))
    await wait(A_LONG_TIME)
    expect(requests).toHaveLength(1)

    await requests[0].succeed()
    expect(status()).toBe('unsaved')
    await wait(SAVE_DELAY_MS)
    expect(requests).toHaveLength(2)
    expect(requests[1]).toMatchObject({ baseVersion: 2, draft: text('third') })
    await requests[1].succeed()
    expect(status()).toBe('saved')
  })
})

describe('problems that stop saving', () => {
  it.each([
    [409, 'conflict'],
    [403, 'read-only'],
    [404, 'no-access'],
  ])('stops after a %i and keeps the text', async (code, expected) => {
    const { saver, requests, status } = setUp()
    saver.change({ title: 'Mine', ...text('old') })
    await wait(SAVE_DELAY_MS)
    saver.change(text('typed during the save'))
    await requests[0].fail(code)
    expect(status()).toBe(expected)

    saver.change(text('typed afterwards'))
    await wait(A_LONG_TIME)
    saver.retryNow()
    saver.resume()
    expect(await saver.flush()).toBe(false)
    saver.dispose()
    expect(requests).toHaveLength(1)
    expect(status()).toBe(expected)
    expect(saver.pendingDraft).toEqual({ title: 'Mine', ...text('typed afterwards') })
  })
})

describe('problems that pass', () => {
  it.each([0, 500, 503])('retries after a %i with growing delays', async (code) => {
    const { saver, requests, status } = setUp()
    saver.change({ title: 'Kept', ...text('old') })
    await wait(SAVE_DELAY_MS)
    await requests[0].fail(code)
    expect(status()).toBe('retrying')

    saver.change(text('newer'))
    await wait(RETRY_DELAYS_MS[0] - 1)
    expect(requests).toHaveLength(1)
    await wait(1)
    expect(requests[1]).toMatchObject({ baseVersion: 1, draft: { title: 'Kept', ...text('newer') } })
    await requests[1].fail(code)
    await wait(RETRY_DELAYS_MS[1])
    await requests[2].succeed()
    expect(status()).toBe('saved')
  })

  it('retries at once when the connection is back', async () => {
    const { saver, requests } = setUp()
    saver.change(text('a'))
    await wait(SAVE_DELAY_MS)
    await requests[0].fail(0)
    saver.retryNow()
    expect(requests).toHaveLength(2)
  })

  it('waits for a new login and then sends everything', async () => {
    const { saver, requests, status } = setUp()
    saver.change(text('a'))
    await wait(SAVE_DELAY_MS)
    await requests[0].fail(401)
    expect(status()).toBe('signed-out')
    saver.change({ title: 'Later' })
    await wait(A_LONG_TIME)
    expect(requests).toHaveLength(1)
    saver.resume()
    expect(requests[1].draft).toEqual({ title: 'Later', ...text('a') })
  })

  it('tries refused content again only after another edit', async () => {
    const { saver, requests, status } = setUp()
    saver.change(text('too big'))
    await wait(SAVE_DELAY_MS)
    await requests[0].fail(422)
    expect(status()).toBe('rejected')
    await wait(A_LONG_TIME)
    expect(requests).toHaveLength(1)
    saver.change(text('smaller'))
    await wait(SAVE_DELAY_MS)
    await requests[1].succeed()
    expect(status()).toBe('saved')
  })
})

describe('a save whose answer got lost', () => {
  async function loseAnswerThenConflict(latest: { version: number; title: string }) {
    const test = setUp(1, { ...EMPTY, ...latest })
    test.saver.change({ title: 'My  title ' })
    await wait(SAVE_DELAY_MS)
    await test.requests[0].fail(0)
    test.saver.change({ title: 'Typed since' })
    await wait(RETRY_DELAYS_MS[0])
    await test.requests[1].fail(409)
    return test
  }

  it('is recognised as our own, and saving continues from it', async () => {
    const { requests, status } = await loseAnswerThenConflict({ version: 2, title: 'My title' })
    expect(requests[2]).toMatchObject({ baseVersion: 2, draft: { title: 'Typed since' } })
    await requests[2].succeed()
    expect(status()).toBe('saved')
  })

  it.each([
    ['different content', { version: 2, title: 'Theirs' }],
    ['a later version', { version: 3, title: 'My title' }],
  ])('is a real conflict when the server has %s', async (_case, latest) => {
    const { saver, requests, status } = await loseAnswerThenConflict(latest)
    expect(status()).toBe('conflict')
    expect(requests).toHaveLength(2)
    expect(saver.pendingDraft).toEqual({ title: 'Typed since' })
  })
})

describe('leaving', () => {
  it('flush saves pending edits at once, including edits made during a save', async () => {
    const { saver, requests } = setUp()
    saver.change(text('a'))
    const flushed = saver.flush()
    expect(requests).toHaveLength(1)
    saver.change(text('b'))
    await requests[0].succeed()
    expect(requests[1]).toMatchObject({ baseVersion: 2, draft: text('b') })
    await requests[1].succeed()
    expect(await flushed).toBe(true)
  })

  it('flush reports failure so the page can warn', async () => {
    const { saver, requests } = setUp()
    saver.change(text('a'))
    const flushed = saver.flush()
    await requests[0].fail(0)
    expect(await flushed).toBe(false)
    expect(saver.hasUnsavedChanges()).toBe(true)
  })

  it('dispose sends pending edits once and never retries', async () => {
    const { saver, requests } = setUp()
    saver.change(text('a'))
    saver.dispose()
    expect(requests).toHaveLength(1)
    await requests[0].fail(0)
    await wait(A_LONG_TIME)
    expect(requests).toHaveLength(1)
  })

  it('dispose during a save still sends the edits made since', async () => {
    const { saver, requests } = setUp()
    saver.change(text('a'))
    await wait(SAVE_DELAY_MS)
    saver.change(text('b'))
    saver.dispose()
    await requests[0].succeed()
    expect(requests[1]).toMatchObject({ baseVersion: 2, draft: text('b') })
  })

  it('discard sends nothing', async () => {
    const { saver, requests } = setUp()
    saver.change(text('a'))
    saver.discard()
    await wait(A_LONG_TIME)
    expect(requests).toHaveLength(0)
    expect(saver.hasUnsavedChanges()).toBe(false)
  })
})
