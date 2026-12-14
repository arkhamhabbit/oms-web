import { calls, json, resetFetch, respondWith } from '@/test/fake-fetch'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { MemberNotificationsCard } from '@/components/notifications/MemberNotificationsCard'
import { formatDateTime } from '@/lib/dates'
import { NO_PHONE } from '@/lib/notifications'

const STATUS = {
  hasPhone: true,
  phoneReportedAt: '2026-12-14T14:00:00Z',
  reminders: true,
  offers: true,
  chosenAt: '2026-12-14T15:00:00Z',
}
const notification = (over: Record<string, unknown>) => ({
  id: 'n1',
  type: 'GOAL_REACHED',
  state: 'RELEASED',
  decidedAt: '2026-12-14T14:56:00Z',
  releaseAt: '2026-12-14T14:56:00Z',
  releasedAt: '2026-12-14T14:56:29Z',
  title: 'Goal reached!',
  body: 'Claim it before it expires.',
  deliveries: [],
  ...over,
})

let status: Record<string, unknown>
let rows: unknown[]
let totalPages: number

beforeEach(() => {
  resetFetch()
  status = STATUS
  rows = [notification({})]
  totalPages = 1
  respondWith((call) => {
    if (call.url.pathname.endsWith('/notification-status')) return json(200, status)
    return json(200, { content: rows, totalElements: rows.length, totalPages, page: 0, size: 10 })
  })
})

function render() {
  rtlRender(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemberNotificationsCard userId="u1" />
    </QueryClientProvider>
  )
}

const list = () => screen.findByRole('list', { name: 'Notification list' })

describe("a member's notifications", () => {
  it('says there is no phone', async () => {
    status = { hasPhone: false, reminders: true, offers: true, chosenAt: null }
    rows = []
    render()
    expect(await screen.findByText(NO_PHONE)).toBeTruthy()
    expect(await screen.findByText('No notifications yet.')).toBeTruthy()
    expect(screen.getByText(/not chosen yet, so both are on/)).toBeTruthy()
  })

  it('says what the member turned off, and when', async () => {
    status = { ...STATUS, reminders: false, offers: false }
    render()
    expect(
      await screen.findByText(
        `Reminders off · Rewards and offers off · chosen ${formatDateTime(STATUS.chosenAt)}`
      )
    ).toBeTruthy()
    expect(screen.getByText(/A phone is registered/)).toBeTruthy()
  })

  it.each([
    ['DECIDED', 'Waiting to be sent'],
    ['HELD', `Waiting until ${formatDateTime('2026-12-15T02:30:00Z')} (quiet hours)`],
  ])('shows a %s one by its type only', async (state, line) => {
    rows = [notification({ state, releaseAt: '2026-12-15T02:30:00Z', releasedAt: null })]
    render()
    const items = await list()
    expect(within(items).getByText('Goal reached')).toBeTruthy()
    expect(within(items).getByText(line)).toBeTruthy()
    expect(within(items).queryByText('Goal reached!')).toBeNull()
  })

  it('shows a released one with its words, handed to the app and not claimed as sent', async () => {
    render()
    const items = await list()
    expect(within(items).getByText('Goal reached!')).toBeTruthy()
    expect(within(items).getByText('Claim it before it expires.')).toBeTruthy()
    expect(
      within(items).getByText(
        `Handed to the app to send at ${formatDateTime('2026-12-14T14:56:29Z')}`
      )
    ).toBeTruthy()
    expect(within(items).queryByText(/Sent to the phone/)).toBeNull()
  })

  it.each([
    ['NO_LONGER_TRUE', 'It was no longer true.'],
    ['SUPERSEDED', 'A later state of the order replaced it.'],
    ['NUDGE_LIMIT', "The day's reminder limit was reached."],
    ['EXPIRED', 'It was too old to send.'],
    ['TYPE_OFF', 'This type is switched off.'],
    ['OPTED_OUT', 'The member has turned reminders off.'],
    ['ACCOUNT_INACTIVE', 'The account is not active.'],
    ['NO_PHONE', 'The member has no phone registered.'],
  ])("shows a drop for %s with the server's sentence", async (dropReason, dropMessage) => {
    rows = [
      notification({
        state: 'DROPPED',
        releasedAt: null,
        title: null,
        body: null,
        dropReason,
        dropMessage,
      }),
    ]
    render()
    expect(within(await list()).getByText(`Not sent: ${dropMessage}`)).toBeTruthy()
  })

  it.each([
    ['SENT', null, 'Accepted by the push service'],
    ['REFUSED', 'DeviceNotRegistered', 'Refused: DeviceNotRegistered'],
    ['NO_PHONE', null, 'No phone'],
    ['EXPIRED', null, 'Expired before it could be sent'],
  ])('reports a %s delivery with its time', async (outcome, error, words) => {
    rows = [
      notification({
        deliveries: [{ id: 'd1', outcome, error, attemptedAt: '2026-12-14T14:57:00Z' }],
      }),
    ]
    render()
    const reports = await screen.findByRole('list', { name: 'Delivery reports' })
    expect(reports.textContent).toBe(`${words} — ${formatDateTime('2026-12-14T14:57:00Z')}`)
  })

  it('pages, and has no button that sends anything', async () => {
    totalPages = 2
    const user = userEvent.setup()
    render()
    await list()
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Previous', 'Next'])
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() =>
      expect(calls.some((c) => c.url.searchParams.get('page') === '1')).toBe(true)
    )
    expect(calls.every((c) => c.method === 'GET')).toBe(true)
  })
})
