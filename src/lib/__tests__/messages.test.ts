import { beforeEach, describe, expect, it } from 'vitest'

import {
  WHOLE_DOCUMENT_WHY,
  initialMode,
  insertAt,
  isWholeDocument,
  mayBeSimplified,
  memberEmailText,
  offeredFor,
  recalledMode,
  refusedLine,
  rememberMode,
  testSendText,
} from '@/lib/messages'

const KEY = { channel: 'EMAIL', type: 'ORDER_CONFIRMED' } as const

describe('what the visual editor may touch', () => {
  it.each([
    '<!DOCTYPE html><html><body>x</body></html>',
    '<html><body>x</body></html>',
    '<p>x</p><style>p{color:red}</style>',
    '<!--[if mso]><table><tr><td><![endif]--><p>x</p>',
  ])('treats %s as a whole document', (html) => {
    expect(isWholeDocument(html)).toBe(true)
  })

  it('treats a plain fragment as editable visually, without the warning', () => {
    const html = '<p>Hello {{memberName}}</p><ul><li>one</li></ul>'
    expect(isWholeDocument(html)).toBe(false)
    expect(mayBeSimplified(html)).toBe(false)
  })

  it.each([
    '<table cellpadding="0"><tr><td>x</td></tr></table>',
    '<table><tr><td><table><tr><td>x</td></tr></table></td></tr></table>',
    '<p>x</p><!-- a note -->',
  ])('warns before simplifying %s', (html) => {
    expect(isWholeDocument(html)).toBe(false)
    expect(mayBeSimplified(html)).toBe(true)
  })

  it('says why Visual is off in plain words', () => {
    expect(WHOLE_DOCUMENT_WHY).toBe(
      'This email is a complete HTML document. Edit it in Source so nothing is changed.'
    )
  })
})

describe('the mode a message opens in', () => {
  beforeEach(() => window.localStorage.clear())

  it('opens a whole document in Source whatever was remembered', () => {
    rememberMode(KEY, 3, 'visual')
    expect(initialMode(KEY, 3, '<!DOCTYPE html><html></html>')).toBe('source')
  })

  it('remembers the mode per message and revision', () => {
    rememberMode(KEY, 3, 'visual')
    expect(recalledMode(KEY, 3)).toBe('visual')
    expect(recalledMode(KEY, 4)).toBeUndefined()
    expect(recalledMode({ channel: 'EMAIL', type: 'WELCOME' }, 3)).toBeUndefined()
    expect(initialMode(KEY, 3, '<p>x</p>')).toBe('visual')
  })

  it('judges by content when nothing is remembered', () => {
    expect(initialMode(KEY, 1, '<p>x</p>')).toBe('visual')
    // someone edited it and nothing says where: it may have been pasted in Source
    expect(initialMode(KEY, 1, '<p>x</p>', true)).toBe('source')
    expect(initialMode(KEY, 1, '<table width="600"><tr><td>x</td></tr></table>')).toBe('source')
  })
})

describe('variables and refusals', () => {
  it('inserts {{name}} at the selection and puts the caret after it', () => {
    expect(insertAt('Hello , bye', 6, 6, 'memberName')).toEqual({
      text: 'Hello {{memberName}}, bye',
      caret: 6 + '{{memberName}}'.length,
    })
    expect(insertAt('abcdef', 1, 4, 'x').text).toBe('a{{x}}ef')
  })

  it('offers blocks and parts only in a body', () => {
    const vars = [
      { name: 'a', kind: 'TEXT' },
      { name: 'b', kind: 'LINK' },
      { name: 'c', kind: 'BLOCK' },
      { name: 'd', kind: 'PART' },
    ]
    expect(offeredFor(vars, 'plain').map((v) => v.name)).toEqual(['a', 'b'])
    expect(offeredFor(vars, 'body')).toHaveLength(4)
  })

  it('reads the line a refusal names', () => {
    expect(refusedLine('Line 4: {{orderTotl}} in the body is not a variable')).toBe(4)
    expect(refusedLine('The body is empty.')).toBeUndefined()
  })

  it('words the three test-send outcomes', () => {
    expect(testSendText({ outcome: 'SENT', to: 'a@b.c' })).toBe('Sent to a@b.c.')
    expect(testSendText({ outcome: 'NOT_SENT', sentence: 'Mail is switched off.' })).toBe(
      'Not sent — Mail is switched off.'
    )
    expect(testSendText({ outcome: 'FAILED', sentence: 'Relay refused.' })).toBe(
      'Failed — Relay refused.'
    )
  })

  it("words a member's email", () => {
    expect(memberEmailText({ state: 'SENT' })).toBe('Sent')
    expect(memberEmailText({ state: 'NOT_SENT', sentence: 'No verified email.' })).toBe(
      'Not sent — No verified email.'
    )
    expect(memberEmailText({ state: 'FAILED', sentence: '550 no such user' })).toBe(
      'Failed — 550 no such user'
    )
  })
})
