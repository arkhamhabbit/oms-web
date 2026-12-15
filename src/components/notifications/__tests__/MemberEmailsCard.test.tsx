import { calls, json, refusal, resetFetch, respondWith } from '@/test/fake-fetch'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { FELL_BACK_NOTE, MemberEmailsCard } from '@/components/notifications/MemberEmailsCard'

const E = (over: Record<string, unknown>) => ({
  id: 'e',
  messageType: 'ORDER_CONFIRMED',
  name: 'Order confirmed',
  state: 'SENT',
  reason: null,
  sentence: null,
  address: 'asha@example.com',
  attempts: 1,
  decidedAt: '2026-12-14T10:00:00Z',
  nextAttemptAt: null,
  concludedAt: '2026-12-14T10:00:05Z',
  templateRevision: 2,
  fellBack: false,
  ...over,
})

let reply: () => Response
beforeEach(() => {
  resetFetch()
  respondWith(() => reply())
})

function open() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemberEmailsCard userId="u1" />
    </QueryClientProvider>
  )
}

describe("a member's emails", () => {
  it('lists which email, the address, what became of it, attempts and the fallback mark', async () => {
    reply = () =>
      json(200, {
        content: [
          E({ id: '1' }),
          E({
            id: '2',
            name: 'Welcome',
            state: 'NOT_SENT',
            sentence: 'Mail is switched off in this environment (EMAIL_CHANNEL=log).',
            attempts: 0,
            address: null,
          }),
          E({
            id: '3',
            name: 'Order shipped',
            state: 'FAILED',
            sentence: '550 5.1.1 no such user',
            attempts: 5,
            fellBack: true,
          }),
        ],
        totalPages: 1,
      })
    open()
    const list = await screen.findByRole('list', { name: 'Email list' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(within(rows[0]).getByText('Sent')).toBeTruthy()
    expect(within(rows[0]).getByText(/To asha@example.com/)).toBeTruthy()
    expect(within(rows[1]).getByText(/Not sent — Mail is switched off/)).toBeTruthy()
    expect(within(rows[1]).getByText(/No address yet/)).toBeTruthy()
    expect(within(rows[2]).getByText('Failed — 550 5.1.1 no such user')).toBeTruthy()
    expect(within(rows[2]).getByText(/5 attempts/)).toBeTruthy()
    expect(within(rows[2]).getByText(FELL_BACK_NOTE)).toBeTruthy()
    expect(within(rows[0]).queryByText(FELL_BACK_NOTE)).toBeNull()
    expect(calls[0].url.pathname).toBe('/api/admin/users/u1/emails')
  })

  it('says when there are none', async () => {
    reply = () => json(200, { content: [], totalPages: 0 })
    open()
    await screen.findByText('No emails yet.')
  })

  it('says why it could not be read', async () => {
    reply = () => refusal(404, 'NOT_FOUND', 'No such member.')
    open()
    await screen.findByText('No such member.')
  })
})
