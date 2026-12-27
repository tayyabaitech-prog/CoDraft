import { expect, it } from 'vitest'
import { isSameDraft } from './draft'

const stored = {
  title: 'Plan',
  content: { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 } }, { type: 'paragraph' }] },
}

it('ignores key order and spaces the server tidies', () => {
  const content = { content: [{ attrs: { level: 1 }, type: 'heading' }, { type: 'paragraph' }], type: 'doc' }
  expect(isSameDraft({ title: ' Plan ', content }, stored)).toBe(true)
  expect(isSameDraft({ title: 'Plan' }, stored)).toBe(true)
})

it('notices any real difference', () => {
  const reordered = { type: 'doc', content: [...stored.content.content].reverse() }
  expect(isSameDraft({ content: reordered }, stored)).toBe(false)
  expect(isSameDraft({ title: 'Other' }, stored)).toBe(false)
})
