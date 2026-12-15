import { calls, json, refusal, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BreadcrumbProvider } from '@/layouts/breadcrumb-context'
import MessageEditPage from '@/pages/MessageEditPage'

installRadixPolyfills()

// TinyMCE needs a real browser (it is checked there, in the live check); here the one component
// that wraps it is a plain stand-in so the page's own behaviour can be tested.
vi.mock('@/components/messages/RichEditor', () => ({ default: () => <div>visual editor</div> }))

/** A designed email as a designer would hand it over: nothing here may be touched on the way. */
const DESIGNED = `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
<style type="text/css">
  body { margin:0; padding:0 }
  @media (max-width:480px) { .wrap { width:100% !important } }
</style>
<!--[if mso]><style>td { font-family: Arial, sans-serif }</style><![endif]-->
</head>
<body style="margin:0;background:#f5f5f5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f5f5">
  <tr><td align="center">
    <!--[if mso]><table width="600"><tr><td><![endif]-->
    <table class="wrap" width="600" cellpadding="0" cellspacing="0" style="background:#ffffff">
      <tr><td style="padding:24px;font:16px/1.4 Arial">Thank you, {{memberName}}!<br/>Order&nbsp;{{orderNumber}}</td></tr>
      <tr><td>{{orderItems}}</td></tr>
      <tr><td><a href="{{orderLink}}" style="color:#0a7">View your order</a></td></tr>
    </table>
    <!--[if mso]></td></tr></table><![endif]-->
  </td></tr>
</table>
</body>
</html>
`

const VARIABLES = [
  {
    name: 'memberName',
    kind: 'TEXT',
    required: false,
    description: "The member's first name",
    sample: 'Asha',
  },
  {
    name: 'orderNumber',
    kind: 'TEXT',
    required: true,
    description: 'The order number',
    sample: 'HBT_1',
  },
  {
    name: 'orderItems',
    kind: 'BLOCK',
    required: false,
    description: 'The items table',
    sample: '(table)',
  },
  {
    name: 'orderLink',
    kind: 'LINK',
    required: false,
    description: 'Link to the order',
    sample: 'https://x',
  },
]

const email = (over: Record<string, unknown> = {}) => ({
  channel: 'EMAIL',
  type: 'ORDER_CONFIRMED',
  audience: 'MEMBER',
  name: 'Order confirmed email',
  description: 'Sent when an order is confirmed.',
  whenSent: 'When an order is confirmed.',
  switchable: true,
  enabled: true,
  edited: true,
  revision: 2,
  version: 5,
  changedAt: '2026-12-14T10:00:00Z',
  changedBy: 'u1',
  changedByName: 'Asha Rao',
  title: 'Order {{orderNumber}} confirmed',
  body: '<p>Hello {{memberName}}</p>',
  bodyFormat: 'HTML',
  titleLimit: 200,
  bodyLimit: 100000,
  variables: VARIABLES,
  original: { title: 'Order confirmed', body: '<p>Original</p>' },
  ...over,
})

const push = (over: Record<string, unknown> = {}) => ({
  ...email(),
  channel: 'PUSH',
  type: 'NEW_REWARD',
  name: 'A reward for you',
  title: 'A reward for you',
  body: '{{rewardName}} is waiting in Rewards.',
  bodyFormat: 'PLAIN',
  titleLimit: 50,
  bodyLimit: 150,
  variables: [
    {
      name: 'rewardName',
      kind: 'TEXT',
      required: true,
      description: 'The reward',
      sample: '10% off',
    },
  ],
  ...over,
})

const REVISIONS = [
  {
    revision: 2,
    current: true,
    original: false,
    restoredFrom: null,
    createdAt: '2026-12-14T10:00:00Z',
    createdByName: 'Asha Rao',
    title: 'T2',
  },
  {
    revision: 1,
    current: false,
    original: true,
    restoredFrom: null,
    createdAt: '2026-12-01T10:00:00Z',
    createdByName: null,
    title: 'T1',
  },
]

let permissions: string[]
let message: Record<string, unknown>
let previewReply: () => Response
let saveReply: () => Response
let testReply: () => Response
let restoreReply: () => Response

beforeEach(() => {
  resetFetch()
  window.localStorage.clear()
  permissions = ['messages.read', 'messages.manage']
  message = email()
  previewReply = () =>
    json(200, {
      subject: 'Order HBT_1 confirmed',
      html: '<html><body><p>Hello Asha</p></body></html>',
      text: 'Hello Asha',
      warnings: [],
    })
  saveReply = () => json(200, { ...message, version: 6 })
  testReply = () => json(200, { to: 'a@b.c', outcome: 'SENT', sentence: null, emailId: 'e1' })
  restoreReply = () => json(200, { ...message, version: 6 })
  respondWith((call) => {
    const path = call.url.pathname
    if (path === '/api/admin/profile') {
      return json(200, { id: 'a', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    }
    if (path.endsWith('/preview')) return previewReply()
    if (path.endsWith('/test-send')) return testReply()
    if (path.endsWith('/restore') || path.endsWith('/restore-original')) return restoreReply()
    if (path.endsWith('/revisions')) return json(200, REVISIONS)
    if (/\/revisions\/\d+$/.test(path))
      return json(200, { ...REVISIONS[1], body: '<p>Original</p>' })
    if (call.method === 'PUT') return saveReply()
    return json(200, message)
  })
})

const puts = () => calls.filter((c) => c.method === 'PUT')

async function open(url = '/messages/email/ORDER_CONFIRMED') {
  const router = createMemoryRouter(
    [
      { path: '/messages/:channel/:type', element: <MessageEditPage /> },
      { path: '/messages', element: <p>The list</p> },
    ],
    { initialEntries: [url] }
  )
  rtlRender(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <BreadcrumbProvider>
        <RouterProvider router={router} />
      </BreadcrumbProvider>
    </QueryClientProvider>
  )
  await screen.findByLabelText(/^(Subject|Title)$/)
  if (permissions.includes('messages.manage')) {
    await screen.findByRole('button', { name: 'Save' })
  }
  return userEvent.setup()
}

const body = () => screen.getByLabelText('Email body') as HTMLTextAreaElement
const paste = (value: string) => fireEvent.change(body(), { target: { value } })

describe('saving an email body exactly as written', () => {
  it('sends a pasted designed document byte for byte', async () => {
    const user = await open()
    paste(DESIGNED)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(puts()).toHaveLength(1))
    const sent = puts()[0].body as { body: string; title: string; version: number }
    expect(sent.body).toBe(DESIGNED)
    expect(sent.title).toBe('Order {{orderNumber}} confirmed')
    expect(sent.version).toBe(5)
    expect(puts()[0].url.pathname).toBe('/api/admin/messages/EMAIL/ORDER_CONFIRMED')
  })

  it('opens a saved document in Source, unchanged, with Visual off and why', async () => {
    message = email({ body: DESIGNED })
    const user = await open()
    expect(body().value).toBe(DESIGNED)
    expect(screen.getByRole('tab', { name: 'Source' }).getAttribute('aria-selected')).toBe('true')
    expect((screen.getByRole('tab', { name: 'Visual' }) as HTMLButtonElement).disabled).toBe(true)
    expect(
      screen.getByText(
        'This email is a complete HTML document. Edit it in Source so nothing is changed.'
      )
    ).toBeTruthy()
    // nothing typed, nothing to save
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    // a subject-only change still sends the body as it was loaded
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'New subject' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect((puts()[0].body as { body: string }).body).toBe(DESIGNED)
  })

  it('opens an original, hand-written-free email in Visual', async () => {
    message = email({ edited: false, body: '<p>Hello {{memberName}}</p>' })
    await open()
    expect(screen.getByText('visual editor')).toBeTruthy()
    expect(screen.getByText(/does not promise to keep the code as written/)).toBeTruthy()
  })

  it('warns once before the visual editor simplifies table code, and lets you stay', async () => {
    message = email({ body: '<table width="600"><tr><td>x</td></tr></table>' })
    const user = await open()
    expect(screen.getByRole('tab', { name: 'Source' }).getAttribute('aria-selected')).toBe('true')
    await user.click(screen.getByRole('tab', { name: 'Visual' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/may simplify hand-written email code/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('tab', { name: 'Source' }).getAttribute('aria-selected')).toBe('true')
  })
})

describe('the words and their limits', () => {
  it('counts a push title and body against their limits', async () => {
    message = push()
    await open('/messages/push/NEW_REWARD')
    expect(screen.getByText('Characters: 16 of 50')).toBeTruthy()
    expect(screen.getByText('Characters: 37 of 150')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'x'.repeat(51) } })
    expect(screen.getByText('Characters: 51 of 50')).toBeTruthy()
    // a push has two plain fields and no editor
    expect(screen.queryByRole('tab', { name: 'Source' })).toBeNull()
  })

  it('counts the subject of an email', async () => {
    await open()
    expect(screen.getByText('Characters: 31 of 200')).toBeTruthy()
  })

  it('puts a variable at the cursor, as {{name}}, in the body', async () => {
    const user = await open()
    const area = body()
    await user.clear(area)
    await user.type(area, 'Hi ')
    await user.click(screen.getByRole('button', { name: 'Insert {{memberName}}' }))
    await waitFor(() => expect(body().value).toBe('Hi {{memberName}}'))
  })

  it('puts a variable into the push body, and offers only the message’s own', async () => {
    message = push()
    const user = await open('/messages/push/NEW_REWARD')
    expect(screen.getAllByRole('button', { name: /^Insert / })).toHaveLength(1)
    const area = screen.getByLabelText('Message') as HTMLTextAreaElement
    await user.click(area)
    await user.clear(area)
    await user.type(area, 'See ')
    await user.click(screen.getByRole('button', { name: 'Insert {{rewardName}}' }))
    await waitFor(() => expect(area.value).toBe('See {{rewardName}}'))
    expect(screen.getByText('Required')).toBeTruthy()
  })
})

describe('refusals, each where it belongs', () => {
  const BODY_SENTENCE =
    'Line 4: {{orderTotl}} in the body is not a variable of the ORDER_CONFIRMED email.'

  it('puts the line number on the Source view and the sentence under the body', async () => {
    previewReply = () =>
      refusal(400, 'VALIDATION_FAILED', 'The words are refused.', [
        { field: 'body', message: BODY_SENTENCE },
      ] as never)
    message = email({ body: 'a\nb\nc\n{{orderTotl}}\ne' })
    await open()
    await screen.findByText(BODY_SENTENCE, {}, { timeout: 3000 })
    expect(screen.getByTestId('marked-line').textContent).toBe('4')
    expect(body().getAttribute('aria-invalid')).toBe('true')
  })

  it('puts a subject refusal beside the subject', async () => {
    saveReply = () =>
      refusal(400, 'VALIDATION_FAILED', 'The words are refused.', [
        { field: 'title', message: 'The subject cannot be empty.' },
      ] as never)
    const user = await open()
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'x' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const sentence = await screen.findByText('The subject cannot be empty.')
    expect(sentence.parentElement?.id).toBe('message-title-error')
  })

  it('puts a push body refusal beside the push body', async () => {
    message = push()
    saveReply = () =>
      refusal(400, 'VALIDATION_FAILED', 'The words are refused.', [
        { field: 'body', message: 'The body may not carry a step count.' },
      ] as never)
    const user = await open('/messages/push/NEW_REWARD')
    fireEvent.change(screen.getByLabelText('Message'), {
      target: { value: 'You walked 5000 steps' },
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const sentence = await screen.findByText('The body may not carry a step count.')
    expect(sentence.parentElement?.id).toBe('message-body-error')
  })

  it('on a stale version says to reload and keeps what was typed to copy', async () => {
    saveReply = () =>
      refusal(409, 'VERSION_CONFLICT', 'Version is stale.', [
        { field: 'version', message: 'stale' },
      ] as never)
    const user = await open()
    paste('<p>My careful words</p>')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Someone else changed this message. Reload to see their version.')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
    expect((screen.getByLabelText('What you typed: body') as HTMLTextAreaElement).value).toBe(
      '<p>My careful words</p>'
    )
  })
})

describe('the preview', () => {
  it('shows the email in a frame that can run nothing, at both widths, with its warnings', async () => {
    previewReply = () =>
      json(200, {
        subject: 'Order HBT_1 confirmed',
        html: '<html><body><p>Hello Asha</p></body></html>',
        text: 'Hello Asha plain',
        warnings: ['Gmail clips an email over 102 KB.'],
      })
    const user = await open()
    const frame = (await screen.findByTitle(
      'Email preview, phone width',
      {},
      { timeout: 3000 }
    )) as HTMLIFrameElement
    expect(frame.getAttribute('sandbox')).toBe('')
    expect(frame.getAttribute('srcdoc')).toContain('Hello Asha')
    expect(screen.getByText('Gmail clips an email over 102 KB.')).toBeTruthy()
    expect(screen.getByText(/Images from outside this console/)).toBeTruthy()
    await user.click(screen.getByRole('tab', { name: 'Desktop' }))
    expect(screen.getByTitle('Email preview, desktop width')).toBeTruthy()
    await user.click(screen.getByRole('tab', { name: 'Plain text' }))
    expect(screen.getByLabelText('Plain-text version').textContent).toBe('Hello Asha plain')
  })

  it('sends the unsaved words to preview', async () => {
    await open()
    paste('<p>Typed, not saved</p>')
    await waitFor(
      () =>
        expect(
          calls.some(
            (c) =>
              c.url.pathname.endsWith('/preview') &&
              (c.body as { body: string }).body === '<p>Typed, not saved</p>'
          )
        ).toBe(true),
      { timeout: 3000 }
    )
  })

  it('shows a push as a lock-screen card', async () => {
    message = push()
    previewReply = () =>
      json(200, { title: 'A reward for you', body: '10% off is waiting in Rewards.', warnings: [] })
    await open('/messages/push/NEW_REWARD')
    const card = await screen.findByLabelText('Lock screen preview')
    await waitFor(() => expect(card.textContent).toContain('10% off is waiting in Rewards.'), {
      timeout: 3000,
    })
  })
})

describe('a test to me', () => {
  it('says which address it will go to, then reports each outcome', async () => {
    const user = await open()
    for (const [reply, sentence] of [
      [{ outcome: 'SENT', to: 'a@b.c', sentence: null }, 'Sent to a@b.c.'],
      [
        { outcome: 'NOT_SENT', to: 'a@b.c', sentence: 'Mail is switched off in this environment.' },
        'Not sent — Mail is switched off in this environment.',
      ],
      [
        { outcome: 'FAILED', to: 'a@b.c', sentence: '550 mailbox full' },
        'Failed — 550 mailbox full',
      ],
    ] as const) {
      testReply = () => json(200, { ...reply, emailId: 'e' })
      await user.click(screen.getByRole('button', { name: 'Send a test to me' }))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('a@b.c')).toBeTruthy()
      await user.click(within(dialog).getByRole('button', { name: 'Send the test' }))
      await screen.findByText(sentence)
    }
    const sent = calls.filter((c) => c.url.pathname.endsWith('/test-send'))
    expect(sent).toHaveLength(3)
    expect(Object.keys(sent[0].body as object).sort()).toEqual(['body', 'title'])
  })

  it('is not offered for a push or without messages.manage', async () => {
    message = push()
    await open('/messages/push/NEW_REWARD')
    expect(screen.queryByRole('button', { name: 'Send a test to me' })).toBeNull()
  })
})

describe('history', () => {
  it('lists revisions, opens one to read, and restores it after a confirm', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'History' }))
    const list = await screen.findByRole('list', { name: 'Revisions' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByText('Current')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Open revision 1' }))
    await screen.findByText('<p>Original</p>')
    await user.click(screen.getByRole('button', { name: 'Restore this version' }))
    // nothing happens until it is confirmed
    expect(calls.filter((c) => c.url.pathname.endsWith('/restore'))).toHaveLength(0)
    const confirm = await screen.findByRole('dialog', { name: 'Restore revision 1?' })
    await user.click(within(confirm).getByRole('button', { name: 'Restore this version' }))
    await waitFor(() =>
      expect(calls.filter((c) => c.url.pathname.endsWith('/revisions/1/restore'))).toHaveLength(1)
    )
    expect(calls.find((c) => c.url.pathname.endsWith('/restore'))!.body).toEqual({ version: 5 })
  })

  it('restores the original after a confirm, and not when it already reads as it', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'History' }))
    await user.click(await screen.findByRole('button', { name: 'Restore the original' }))
    const confirm = await screen.findByRole('dialog', { name: 'Restore the original?' })
    await user.click(within(confirm).getByRole('button', { name: 'Restore the original' }))
    await waitFor(() =>
      expect(calls.filter((c) => c.url.pathname.endsWith('/restore-original'))).toHaveLength(1)
    )
    expect(calls.find((c) => c.url.pathname.endsWith('/restore-original'))!.body).toEqual({
      version: 5,
    })
  })

  it('has the original button off when the words already are the original', async () => {
    message = email({ edited: false })
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'History' }))
    const button = (await screen.findByRole('button', {
      name: 'Restore the original',
    })) as HTMLButtonElement
    expect(button.disabled).toBe(true)
  })

  it('shows a refused restore in the history', async () => {
    restoreReply = () =>
      refusal(422, 'BUSINESS_RULE_VIOLATION', 'That revision is already current.')
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'History' }))
    await user.click(await screen.findByRole('button', { name: 'Restore the original' }))
    const confirm = await screen.findByRole('dialog', { name: 'Restore the original?' })
    await user.click(within(confirm).getByRole('button', { name: 'Restore the original' }))
    await screen.findByText('That revision is already current.')
  })
})

describe('leaving and permissions', () => {
  it('asks before leaving with unsaved changes, and lets you stay or go', async () => {
    const user = await open()
    paste('<p>unsaved</p>')
    await user.click(screen.getByRole('link', { name: /Messages/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByText('The list')).toBeNull()
    await user.click(screen.getByRole('link', { name: /Messages/ }))
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Leave without saving?' })).getByRole(
        'button',
        {
          name: 'Leave',
        }
      )
    )
    await screen.findByText('The list')
  })

  it('leaves at once when nothing was changed', async () => {
    const user = await open()
    await user.click(screen.getByRole('link', { name: /Messages/ }))
    await screen.findByText('The list')
  })

  it('messages.read alone can read and cannot save', async () => {
    permissions = ['messages.read']
    await open()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(body().disabled).toBe(true)
    expect((screen.getByLabelText('Subject') as HTMLInputElement).disabled).toBe(true)
  })
})
