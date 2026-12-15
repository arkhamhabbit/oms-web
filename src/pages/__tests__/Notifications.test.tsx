import { calls, json, refusal, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import { BreadcrumbProvider } from '@/layouts/breadcrumb-context'
import {
  CHANGES_APPLY,
  MEMBERS_CHOICE,
  NOTIFICATION_GROUP_OF,
  QUIET_HOURS_MEANS,
  type NotificationType,
} from '@/lib/notifications'
import NotificationsPage from '@/pages/NotificationsPage'

installRadixPolyfills()

const TYPES = Object.keys(NOTIFICATION_GROUP_OF) as NotificationType[]
// What the messages API serves for each push (W7.1): the page keeps no copy of it.
const WORDING = Object.fromEntries(
  TYPES.map((t) => [
    t,
    {
      channel: 'PUSH',
      type: t,
      name: `Name of ${t}`,
      whenSent: `When ${t} is sent.`,
      title: `Title of ${t}`,
      body: `Body of ${t}`,
    },
  ])
) as unknown as Record<
  NotificationType,
  { name: string; whenSent: string; title: string; body: string }
>
const SETTINGS = {
  switches: Object.fromEntries(TYPES.map((t) => [t, true])),
  stepsReminderAt: '19:00',
  streakAtRiskAt: '20:00',
  claimExpiringLeadMinutes: 180,
  rewardExpiringLeadHours: 24,
  quietHoursStart: '21:00',
  quietHoursEnd: '08:00',
  stepNudgeLimit: 2,
  updatedAt: '2026-12-14T15:00:00Z',
  version: 3,
}

let permissions: string[]
let settings: Record<string, unknown>
let write: () => Response

beforeEach(() => {
  resetFetch()
  permissions = ['notifications.read', 'notifications.manage', 'messages.read']
  settings = SETTINGS
  write = () => json(200, { ...SETTINGS, version: 4 })
  respondWith((call) => {
    if (call.url.pathname === '/api/admin/profile') {
      return json(200, { id: 'a', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    }
    if (call.url.pathname === '/api/admin/messages') {
      return json(
        200,
        TYPES.map((t) => WORDING[t])
      )
    }
    const one = call.url.pathname.match(/^\/api\/admin\/messages\/PUSH\/(\w+)$/)
    if (one) {
      return json(200, WORDING[one[1] as NotificationType])
    }
    return call.method === 'GET' ? json(200, settings) : write()
  })
})

const writes = () => calls.filter((c) => c.method !== 'GET')

async function open() {
  const router = createMemoryRouter([{ path: '/notifications', element: <NotificationsPage /> }], {
    initialEntries: ['/notifications'],
  })
  rtlRender(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <BreadcrumbProvider>
        <RouterProvider router={router} />
      </BreadcrumbProvider>
    </QueryClientProvider>
  )
  if (permissions.includes('messages.read')) {
    await screen.findByRole('switch', { name: WORDING.ORDER_CONFIRMED.name }, { timeout: 5000 })
    // every type's words arrive on a request of their own
    for (const type of TYPES) {
      await screen.findByText(WORDING[type].title, {}, { timeout: 5000 })
    }
  } else {
    // without messages.read the wording cannot be read; the switches still work
    await screen.findByRole('switch', { name: 'Order confirmed' })
  }
  // the profile answers after the settings may have; Save appears once it has
  if (permissions.includes('notifications.manage')) {
    await screen.findByRole('button', { name: 'Save' })
  }
  return userEvent.setup()
}

const GROUPS: [string, NotificationType[]][] = [
  [
    'Order updates',
    ['ORDER_CONFIRMED', 'ORDER_SHIPPED', 'ORDER_OUT_FOR_DELIVERY', 'ORDER_DELIVERED'],
  ],
  ['Reminders', ['GOAL_REACHED', 'CLAIM_EXPIRING', 'STEPS_REMINDER', 'STREAK_AT_RISK']],
  ['Rewards and offers', ['MILESTONE_REWARD', 'NEW_REWARD', 'REWARD_EXPIRING']],
]

describe('notification settings', () => {
  it('shows each type under its group, with when it is sent and its wording', async () => {
    await open()
    for (const [title, types] of GROUPS) {
      const card = screen
        .getByText(title, { selector: '[data-slot="card-title"]' })
        .closest('[data-slot="card"]') as HTMLElement
      expect(within(card).getAllByRole('switch')).toHaveLength(types.length)
      for (const type of types) {
        const wording = WORDING[type]
        expect(within(card).getByRole('switch', { name: wording.name })).toBeTruthy()
        expect(within(card).getByText(wording.whenSent)).toBeTruthy()
        const words = within(card).getByTestId(`wording-${type}`)
        expect(words.textContent).toBe(wording.title + wording.body)
        // the wording is edited on the Messages page
        expect(
          within(words.parentElement as HTMLElement)
            .getByRole('link', { name: 'Edit wording' })
            .getAttribute('href')
        ).toBe(`/messages/push/${type}`)
      }
    }
    expect(screen.getByText(MEMBERS_CHOICE)).toBeTruthy()
    expect(screen.getByText(QUIET_HOURS_MEANS)).toBeTruthy()
    expect(screen.getByText(CHANGES_APPLY)).toBeTruthy()
    expect(screen.queryByText(/editable/i)).toBeNull()
  })

  it.each(TYPES)('switches %s off and saves the whole record', async (type) => {
    const user = await open()
    await user.click(screen.getByRole('switch', { name: WORDING[type].name }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    const record: Record<string, unknown> = { ...SETTINGS }
    delete record.updatedAt
    expect(writes()[0].method).toBe('PUT')
    expect(writes()[0].body).toEqual({
      ...record,
      switches: { ...SETTINGS.switches, [type]: false },
    })
  })

  it('reads the times as they are and sends a changed one', async () => {
    const user = await open()
    const at = screen.getByLabelText('Steps reminder', { selector: 'input' }) as HTMLInputElement
    expect(at.value).toBe('19:00')
    fireEvent.change(at, { target: { value: '18:45' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].body).toMatchObject({ stepsReminderAt: '18:45', version: 3 })
  })

  it.each([
    ['stepsReminderAt', 'Steps reminder'],
    ['streakAtRiskAt', 'Streak reminder'],
    ['claimExpiringLeadMinutes', 'Claim reminder (minutes before)'],
    ['rewardExpiringLeadHours', 'Reward expiry reminder (hours before)'],
    ['quietHoursStart', 'Quiet hours start'],
    ['quietHoursEnd', 'Quiet hours end'],
    ['stepNudgeLimit', 'Step reminders in a day, at most'],
  ])("shows the server's sentence for %s beside its field", async (field, label) => {
    const user = await open()
    const sentence = `The server's sentence about ${field}.`
    write = () =>
      refusal(400, 'VALIDATION_FAILED', 'Some fields are wrong.', [
        { field, message: sentence },
      ] as never)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const message = await screen.findByText(sentence)
    const input = screen.getByLabelText(label, { selector: 'input' })
    expect(input.getAttribute('aria-describedby')).toBe(message.parentElement!.id)
  })

  it('shows a switch error beside its switch, and an unmatched one beside Save', async () => {
    const user = await open()
    write = () =>
      refusal(400, 'VALIDATION_FAILED', 'Some fields are wrong.', [
        { field: 'switches.NEW_REWARD', message: 'Say on or off.' },
        { field: 'quietHours', message: 'Quiet hours last at most 12 hours.' },
      ] as never)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const beside = await screen.findByText('Say on or off.')
    expect(beside.parentElement!.id).toBe('notify-NEW_REWARD-error')
    expect(screen.getByRole('alert').textContent).toBe(
      'Quiet hours: Quiet hours last at most 12 hours.'
    )
  })

  it('on a 409 says it was changed, and reload reads it again', async () => {
    const user = await open()
    write = () => refusal(409, 'VERSION_CONFLICT', 'Stale.')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText(
        'The notification settings was changed by someone else — reload to see the latest, then try again.'
      )
    ).toBeTruthy()
    settings = { ...SETTINGS, stepsReminderAt: '18:00', version: 4 }
    await user.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() =>
      expect(
        (screen.getByLabelText('Steps reminder', { selector: 'input' }) as HTMLInputElement).value
      ).toBe('18:00')
    )
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull()
  })

  it('will not save a lead that is not a number', async () => {
    const user = await open()
    await user.clear(screen.getByLabelText('Step reminders in a day, at most'))
    expect(screen.getByText('Enter a whole number.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('notifications.read alone sees the settings and cannot change them', async () => {
    permissions = ['notifications.read']
    await open()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    for (const control of screen.getAllByRole('switch')) {
      expect((control as HTMLButtonElement).disabled).toBe(true)
    }
    expect((screen.getByLabelText('Quiet hours start') as HTMLInputElement).disabled).toBe(true)
  })
})
