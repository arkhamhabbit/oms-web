import type { components } from '@/api/schema.gen'

type S = components['schemas']
export type MessageSummary = S['MessageSummaryResponse']
export type Message = S['MessageResponse']
export type MessageVariable = S['MessageVariableResponse']
export type MessagePreview = S['PreviewResponse']
export type Revision = S['RevisionResponse']
export type TestSendResult = S['TestSendResponse']
export type EmailLayout = S['EmailLayoutResponse']
export type EmailLayoutRequest = S['UpdateEmailLayoutRequest']
export type MemberEmail = S['MemberEmailResponse']

export type Channel = 'PUSH' | 'EMAIL'
export interface MessageKey {
  channel: Channel
  type: string
}

/** The shared header and footer are edited on their own page, not as messages in the list. */
export const SHARED_PARTS = ['EMAIL_HEADER', 'EMAIL_FOOTER']
export const isSharedPart = (type: string | undefined) => SHARED_PARTS.includes(type ?? '')

export const messagePath = ({ channel, type }: MessageKey) =>
  `/messages/${channel.toLowerCase()}/${type}`

/** Where the Notifications page sends someone to change a push's words. */
export const pushMessagePath = (type: string) => messagePath({ channel: 'PUSH', type })

export const ALWAYS_ON_WHY =
  'Always on: signing in or joining depends on it, so it cannot be switched off.'

export const LAYOUT_NOTE = 'These apply to every email. Preview any email to see them in place.'

// ---- What the visual editor may and may not be trusted with ------------------------------------

/**
 * A complete HTML document, or anything TinyMCE's free editor would drop: a doctype, html, head
 * or body tag, a style block, an Outlook conditional comment. These are Source-only.
 */
export function isWholeDocument(html: string): boolean {
  return (
    /<!doctype/i.test(html) ||
    /<\s*(html|head|body)[\s>]/i.test(html) ||
    /<\s*style[\s>]/i.test(html) ||
    /<!--\s*\[if\b/i.test(html) ||
    /<!\[endif\]/i.test(html)
  )
}

/**
 * Hand-written email code the visual editor may simplify: table layout attributes, inline
 * styles it can rewrite, nested tables, comments. Not Source-only, but it earns the warning.
 */
export function mayBeSimplified(html: string): boolean {
  return (
    /<\s*table[^>]*\s(cellpadding|cellspacing|border|bgcolor|width|align|role)\s*=/i.test(html) ||
    /<\s*(td|th)[^>]*\s(bgcolor|valign|align|width|height)\s*=/i.test(html) ||
    /<\s*table[\s\S]*<\s*table/i.test(html) ||
    /<!--/.test(html) ||
    /<\s*(center|font)[\s>]/i.test(html)
  )
}

export const WHOLE_DOCUMENT_WHY =
  'This email is a complete HTML document. Edit it in Source so nothing is changed.'
export const VISUAL_WARNING =
  'The visual editor may simplify hand-written email code — it can rewrite tables, styles and comments. Staying in Source keeps your code exactly as it is.'
export const VISUAL_CANNOT_PROMISE =
  'The visual editor does not promise to keep the code as written. Only Source saves exactly what you typed.'

export type EditorMode = 'source' | 'visual'

const MODE_PREFIX = 'oms-web.message-mode.'
const modeKey = (key: MessageKey, revision: number | undefined) =>
  `${MODE_PREFIX}${key.channel}.${key.type}.${revision ?? 0}`

/** OMS does not store which mode a revision was last saved in (a contract request), so we remember it here. */
export function rememberMode(key: MessageKey, revision: number | undefined, mode: EditorMode) {
  try {
    window.localStorage.setItem(modeKey(key, revision), mode)
  } catch {
    // storage may be unavailable; the content check below still decides
  }
}

export function recalledMode(
  key: MessageKey,
  revision: number | undefined
): EditorMode | undefined {
  try {
    const value = window.localStorage.getItem(modeKey(key, revision))
    return value === 'source' || value === 'visual' ? value : undefined
  } catch {
    return undefined
  }
}

/**
 * The mode a message opens in. A whole document is always Source. Otherwise what was remembered
 * for this revision; with no memory (another browser, a revision saved elsewhere), a message
 * someone has edited opens in Source — it may have been pasted there — and one still reading as
 * the original, or with nothing hand-written in it, opens in Visual.
 */
export function initialMode(
  key: MessageKey,
  revision: number | undefined,
  body: string,
  edited = false
): EditorMode {
  if (isWholeDocument(body)) {
    return 'source'
  }
  const recalled = recalledMode(key, revision)
  if (recalled) {
    return recalled
  }
  return edited || mayBeSimplified(body) ? 'source' : 'visual'
}

// ---- Variables --------------------------------------------------------------------------------

export const placeholder = (name: string) => `{{${name}}}`

/** Text with `{{name}}` put where the selection was; the caret goes after it. */
export function insertAt(
  text: string,
  start: number,
  end: number,
  name: string
): { text: string; caret: number } {
  const token = placeholder(name)
  return { text: text.slice(0, start) + token + text.slice(end), caret: start + token.length }
}

/** Variables of a kind that may stand in a subject or a push: text only (not a block or a part). */
export function offeredFor<T extends { kind?: string }>(
  variables: T[] | undefined,
  place: 'plain' | 'body'
): T[] {
  return (variables ?? []).filter((v) => place === 'body' || v.kind === 'TEXT' || v.kind === 'LINK')
}

// ---- Refusals ---------------------------------------------------------------------------------

/** The line a refusal names ("Line 4: …"), 1-based, else undefined. */
export function refusedLine(message: string | undefined): number | undefined {
  const match = message?.match(/\bline\s+(\d+)/i)
  return match ? Number(match[1]) : undefined
}

export function countOf(text: string): number {
  return Array.from(text).length
}

// ---- Words for outcomes -----------------------------------------------------------------------

export function testSendText(result: TestSendResult): string {
  switch (result.outcome) {
    case 'SENT':
      return `Sent to ${result.to}.`
    case 'NOT_SENT':
      return `Not sent — ${result.sentence ?? 'mail is off on this server'}`
    case 'FAILED':
      return `Failed — ${result.sentence ?? 'the mail server gave no reason'}`
    default:
      return result.sentence ?? 'The test send gave no outcome.'
  }
}

export function memberEmailText(email: MemberEmail): string {
  const why = email.sentence ? ` — ${email.sentence}` : ''
  switch (email.state) {
    case 'SENT':
      return 'Sent'
    case 'NOT_SENT':
      return `Not sent${why}`
    case 'FAILED':
      return `Failed${why}`
    default:
      return email.nextAttemptAt ? 'Waiting to be sent' : 'Waiting'
  }
}

export const COLOUR_RULE = 'A colour like #1a2b3c: a # and six letters or digits.'
export const FONT_RULE =
  '1–100 characters: letters, digits, spaces, commas, hyphens and single quotes.'
export const isColour = (value: string) => /^#[0-9a-fA-F]{6}$/.test(value)
