import { calls, json, refusal, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { MemberStepsCard } from '@/components/steps/MemberStepsCard'
import {
  addDayConfirm,
  daysText,
  earnStateText,
  indiaToday,
  monthBounds,
  readingOutcomeText,
  reversalText,
  shiftMonth,
} from '@/lib/steps'

installRadixPolyfills()

const TODAY = indiaToday()
const THIS_MONTH = monthBounds(TODAY).from
const day = (over: Record<string, unknown>) => ({
  id: 'd1',
  date: THIS_MONTH,
  steps: 6200,
  goalSteps: 5000,
  goalDay: true,
  reachedBy: 'DATA',
  earnState: 'CLAIMED',
  earnBits: 40,
  earnCarrotsMinor: 0,
  ...over,
})
const page = (content: unknown[]) =>
  json(200, { content, totalElements: content.length, totalPages: 1, page: 0, size: 10 })

const SETTINGS = {
  enabled: true,
  switchVersion: 1,
  provider: 'none',
  simulated: false,
  inEffect: { id: 'v', claimHours: 24, dailyGoalSteps: 5000 },
}
const ALL = ['steps.read', 'steps.correct', 'steps.simulate']

let permissions = ALL
let settings: Record<string, unknown> = SETTINGS
let daysList: unknown[] = []
let readingsList: unknown[] = []
/** What the unfiltered read (the newest 500) answers. */
let allReadings: unknown[] = []
let status: Record<string, unknown> = {}
let write: (path: string) => Response

beforeEach(() => {
  resetFetch()
  permissions = ALL
  settings = SETTINGS
  daysList = [day({})]
  readingsList = []
  allReadings = []
  status = {
    connected: true,
    platform: 'HEALTH_CONNECT',
    connectedAt: '2026-12-09T08:00:00Z',
    lastDataAt: '2026-12-09T10:00:00Z',
    currentStreak: 2,
    longestStreak: 5,
    lastGoalDay: '2026-12-09',
  }
  write = () => json(200, { correction: { reversalOutcome: 'NOT_CLAIMED' }, day: day({}) })
  respondWith((call) => {
    const path = call.url.pathname
    if (call.method !== 'GET') return write(path)
    if (path === '/api/admin/profile')
      return json(200, { id: 'a', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    if (path === '/api/admin/steps/settings') return json(200, settings)
    if (path.endsWith('/step-status')) return json(200, status)
    if (path.endsWith('/step-days')) return page(daysList)
    if (path.endsWith('/step-readings'))
      return json(200, call.url.searchParams.has('from') ? readingsList : allReadings)
    if (path.endsWith('/step-milestones'))
      return json(200, [
        { id: 'a1', dayCount: 2, status: 'PAID', reachedAt: '2026-12-09T10:00:00Z' },
        { id: 'a2', dayCount: 7, status: 'MISSED', missMessage: 'The reward has ended.' },
      ])
    if (path.endsWith('/step-corrections'))
      return page([
        {
          id: 'c1',
          action: 'REMOVE',
          date: '2026-12-08',
          correctedBy: 'staff-1',
          correctedByName: 'Operator',
          correctedAt: '2026-12-09T09:00:00Z',
          reason: 'Wrong device',
        },
      ])
    return json(404, {})
  })
})

function render() {
  rtlRender(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemberStepsCard userId="u1" />
    </QueryClientProvider>
  )
}
const writes = () => calls.filter((c) => c.method !== 'GET')

describe('step wording', () => {
  it('says each earn state in words', () => {
    expect(earnStateText({ earnState: 'CLAIMED' })).toBe('Claimed')
    expect(earnStateText({ earnState: 'LAPSED' })).toBe('Not claimed in time')
    expect(earnStateText({ earnState: 'WITHDRAWN' })).toBe('Removed by the team')
    expect(earnStateText({ earnState: 'NONE' })).toBe('Nothing to claim')
    expect(earnStateText({ earnState: 'CLAIMABLE', claimBy: '2026-12-10T15:36:00Z' })).toMatch(
      /^Can be claimed until 10 Dec 2026/
    )
  })
  it('says each reading outcome in words', () => {
    expect(readingOutcomeText('APPLIED')).toBe('Counted')
    expect(readingOutcomeText('NOT_NEWER')).toBe('Not newer than what we had')
    expect(readingOutcomeText('IMPLAUSIBLE')).toBe('Above the daily maximum — ignored')
    expect(readingOutcomeText('TOO_LATE')).toBe('Too late')
    expect(readingOutcomeText('FUTURE')).toBe('Future date')
  })
  it('says each removal outcome', () => {
    expect(reversalText('NOT_CLAIMED')).toMatch(/Nothing had been claimed/)
    expect(reversalText('REVERSED')).toMatch(/taken back/)
    expect(reversalText('NOT_COVERED')).toBe(
      'The credit had already been spent and was not taken back.'
    )
  })
  it('says one day, not 1 days', () => {
    expect(daysText(1)).toBe('1 day')
    expect(daysText(0)).toBe('0 days')
    expect(daysText(2)).toBe('2 days')
  })
  it('does month arithmetic on India dates', () => {
    expect(monthBounds('2026-02-14')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(shiftMonth('2026-01-31', -1)).toBe('2025-12-01')
    expect(shiftMonth('2026-12-09', 1)).toBe('2027-01-01')
  })
})

describe("a member's steps", () => {
  it('shows connection, streaks, and the month of days', async () => {
    daysList = [
      day({ id: 'd1' }),
      day({
        id: 'd2',
        date: THIS_MONTH.replace(/-01$/, '-02'),
        goalDay: false,
        steps: 900,
        earnState: 'NONE',
        earnBits: 0,
      }),
      day({
        id: 'd3',
        date: THIS_MONTH.replace(/-01$/, '-03'),
        reachedBy: 'TEAM',
        earnState: 'WITHDRAWN',
        lastCorrection: {
          action: 'ADD',
          correctedBy: 'staff-1',
          correctedByName: 'Operator',
          reason: 'Phone broke',
        },
      }),
    ]
    render()
    expect(await screen.findByText('Connected')).toBeTruthy()
    expect(screen.getByText('2 days')).toBeTruthy()
    expect(screen.getByText('5 days')).toBeTruthy()
    expect(screen.getByText('Claimed')).toBeTruthy()
    expect(screen.getByText('Nothing to claim')).toBeTruthy()
    expect(screen.getByText('Removed by the team')).toBeTruthy()
    expect(screen.getByText('added by the team')).toBeTruthy()
    expect(screen.getByText(/Added by Operator: Phone broke/)).toBeTruthy()
    const q = calls.find((c) => c.url.pathname.endsWith('/step-days'))!
    expect(q.url.searchParams.get('from')).toBe(THIS_MONTH)
  })

  it('shows readings with what became of each, flagged ones standing out', async () => {
    readingsList = [
      {
        date: THIS_MONTH,
        steps: 6200,
        sourceId: 'phone',
        provider: 'simulated',
        outcome: 'APPLIED',
      },
      { date: THIS_MONTH, steps: 999999, sourceId: 'watch', outcome: 'IMPLAUSIBLE', flagged: true },
    ]
    render()
    expect(await screen.findByText('Counted')).toBeTruthy()
    expect(screen.getByText('Above the daily maximum — ignored')).toBeTruthy()
  })

  it('says where each reading came from', async () => {
    readingsList = [
      { date: THIS_MONTH, sourceId: 'com.sec.android.app.shealth', provider: 'device' },
      { date: THIS_MONTH, sourceId: 'live-check', provider: 'simulated' },
    ]
    render()
    expect(await screen.findByText('com.sec.android.app.shealth (Phone)')).toBeTruthy()
    expect(screen.getByText('live-check (Test feed)')).toBeTruthy()
  })

  it('lists milestones earned and corrections made, each with who and why', async () => {
    render()
    expect(await screen.findByText(/2-day streak/)).toBeTruthy()
    expect(screen.getByText(/The reward has ended\./)).toBeTruthy()
    expect(screen.getByText(/by Operator: Wrong device/)).toBeTruthy()
  })

  it('names a former team member where the name is null', async () => {
    daysList = [
      day({
        id: 'd9',
        date: THIS_MONTH,
        removedAt: '2026-12-09T09:00:00Z',
        removedBy: 'staff-gone',
        removedByName: null,
        lastCorrection: {
          action: 'REMOVE',
          correctedBy: 'staff-gone',
          correctedByName: null,
          reason: 'Bad data',
        },
      }),
    ]
    render()
    expect(await screen.findByText('removed by a former team member')).toBeTruthy()
    expect(screen.getByText(/Removed by a former team member: Bad data/)).toBeTruthy()
    expect(screen.queryByText(/staff-gone/)).toBeNull()
  })

  it('has no way to correct or feed without the permissions', async () => {
    permissions = ['steps.read']
    settings = { ...SETTINGS, simulated: true }
    render()
    await screen.findByText('Connected')
    expect(screen.queryByRole('button', { name: 'Remove this goal day' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Enter test steps' })).toBeNull()
  })
})

describe('corrections', () => {
  it('removing needs a reason, says what will happen, and reports the outcome', async () => {
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('button', { name: 'Remove this goal day' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/stays removed even if new step data arrives/)).toBeTruthy()
    expect(within(dialog).getByText(/revoke it in Rewards if needed/)).toBeTruthy()
    const submit = within(dialog).getByRole('button', { name: 'Remove this goal day' })
    expect((submit as HTMLButtonElement).disabled).toBe(true)
    await user.type(within(dialog).getByLabelText('Reason (required)'), 'Wrong device')
    write = () =>
      json(200, { correction: { reversalOutcome: 'NOT_COVERED' }, day: day({ goalDay: false }) })
    await user.click(submit)
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].url.pathname).toBe(`/api/admin/users/u1/step-days/${THIS_MONTH}/remove`)
    expect(writes()[0].body).toEqual({ reason: 'Wrong device' })
    expect(
      await within(dialog).findByText('The credit had already been spent and was not taken back.')
    ).toBeTruthy()
  })

  it('says nothing was claimed when nothing was', async () => {
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('button', { name: 'Remove this goal day' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Reason (required)'), 'x')
    await user.click(within(dialog).getByRole('button', { name: 'Remove this goal day' }))
    expect(await within(dialog).findByText(/Nothing had been claimed/)).toBeTruthy()
  })

  it('adding says the claim hours and sends the reason', async () => {
    daysList = [day({ goalDay: false, earnState: 'NONE' })]
    const user = userEvent.setup()
    render()
    await user.click((await screen.findAllByRole('button', { name: 'Add as a goal day' }))[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(addDayConfirm(24))).toBeTruthy()
    expect(within(dialog).getByText(/for 24 hours from now/)).toBeTruthy()
    await user.type(within(dialog).getByLabelText('Reason (required)'), 'Watch was off')
    await user.click(within(dialog).getByRole('button', { name: 'Add as a goal day' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].url.pathname).toBe(`/api/admin/users/u1/step-days/${THIS_MONTH}/add`)
  })

  it("shows the server's refusal as it comes", async () => {
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('button', { name: 'Remove this goal day' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Reason (required)'), 'x')
    write = () => refusal(422, 'BUSINESS_RULE_VIOLATION', 'That day is too far back to correct.')
    await user.click(within(dialog).getByRole('button', { name: 'Remove this goal day' }))
    expect(await within(dialog).findByText('That day is too far back to correct.')).toBeTruthy()
  })

  it('corrects a date with no row', async () => {
    daysList = []
    const user = userEvent.setup()
    render()
    const input = await screen.findByLabelText('Correct a day with no row')
    await user.type(input, '2026-12-01')
    await user.click(screen.getByRole('button', { name: 'Add as a goal day' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(screen.getByRole('heading', { name: /1 Dec 2026/ })).toBeTruthy()
  })
})

describe('the phone connection', () => {
  const region = () => screen.findByRole('region', { name: 'Connection' })
  const readAll = () =>
    calls.filter(
      (c) => c.url.pathname.endsWith('/step-readings') && !c.url.searchParams.has('from')
    )

  it('says the health app, since when, and when the device-connected Bits were paid', async () => {
    status = { ...status, deviceEarnPaidAt: '2026-12-09T09:00:00Z' }
    render()
    const section = await region()
    expect(within(section).getByText('Connected')).toBeTruthy()
    expect(within(section).getByText(/^Health Connect, since 9 Dec 2026/)).toBeTruthy()
    expect(within(section).getByText(/^Last data 9 Dec 2026/)).toBeTruthy()
    expect(within(section).getByText(/^Device-connected Bits paid 9 Dec 2026/)).toBeTruthy()
    expect(readAll()).toHaveLength(0)
  })

  it('calls HealthKit Apple Health', async () => {
    status = { ...status, platform: 'HEALTHKIT' }
    render()
    expect(await screen.findByText(/^Apple Health, since/)).toBeTruthy()
  })

  it('says when a connection ended, and nothing of one that never was', async () => {
    status = { connected: false, disconnectedAt: '2026-12-09T11:00:00Z' }
    render()
    const section = await region()
    expect(within(section).getByText('Not connected')).toBeTruthy()
    expect(within(section).getByText(/^Ended 9 Dec 2026/)).toBeTruthy()
    expect(within(section).queryByText(/since|paid|Last data/)).toBeNull()
    expect(within(section).queryByRole('button', { name: 'Disconnect' })).toBeNull()
  })

  it('says only "Not connected" of a member who never connected', async () => {
    status = { connected: false }
    render()
    const section = await region()
    await waitFor(() => expect(readAll()).toHaveLength(1))
    expect(section.textContent).toBe('ConnectionNot connected')
  })

  it('lists each change with who made it, and the reason when the team did', async () => {
    status = {
      connected: false,
      connectionHistory: [
        {
          id: 'e4',
          action: 'DISCONNECTED',
          actorKind: 'TEAM',
          actorName: null,
          reason: 'Made-up steps',
          occurredAt: '2026-12-09T13:00:00Z',
        },
        {
          id: 'e3',
          action: 'DISCONNECTED',
          actorKind: 'TEAM',
          actorName: 'Operator',
          reason: 'Shared account',
          occurredAt: '2026-12-09T12:00:00Z',
        },
        {
          id: 'e2',
          action: 'PLATFORM_CHANGED',
          platform: 'HEALTHKIT',
          actorKind: 'MEMBER',
          occurredAt: '2026-12-09T11:00:00Z',
        },
        {
          id: 'e1',
          action: 'CONNECTED',
          platform: 'HEALTH_CONNECT',
          actorKind: 'MEMBER',
          occurredAt: '2026-12-09T10:00:00Z',
        },
      ],
    }
    render()
    const items = within(await screen.findByRole('list', { name: 'Connection history' }))
      .getAllByRole('listitem')
      .map((li) => li.textContent!.replace(/^.*? — /, ''))
    expect(items).toEqual([
      'Disconnected by a former team member: Made-up steps',
      'Disconnected by Operator: Shared account',
      'Changed to Apple Health by the member',
      'Connected with Health Connect by the member',
    ])
  })

  const LINE = 'Steps on this account were entered by the test feed.'
  const fed = { date: THIS_MONTH, sourceId: 'simulated', provider: 'simulated' }
  const phoned = { date: THIS_MONTH, sourceId: 'phone', provider: 'device' }

  it('explains "Not connected" when the steps came from the test feed', async () => {
    status = { connected: false }
    allReadings = [fed]
    render()
    expect(await screen.findByText(LINE)).toBeTruthy()
  })

  it.each([
    ['a phone has sent readings too', false, [fed, phoned]],
    ['the member is connected', true, [fed]],
    ['there are no readings', false, []],
  ])('does not say the test feed entered them when %s', async (_, connected, readings) => {
    status = { connected }
    allReadings = readings
    render()
    await region()
    await waitFor(() => expect(readAll()).toHaveLength(connected ? 0 : 1))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByText(LINE)).toBeNull()
  })

  it('offers Disconnect only with steps.correct', async () => {
    permissions = ['steps.read']
    render()
    await region()
    expect(screen.queryByRole('button', { name: 'Disconnect' })).toBeNull()
  })

  it('disconnects with a required reason, saying first what will happen', async () => {
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('button', { name: 'Disconnect' }))
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByText(
        "This stops this member's phone from sending steps. Days, streaks and rewards they already have are kept. The member can connect again from the app."
      )
    ).toBeTruthy()
    const submit = within(dialog).getByRole('button', { name: 'Disconnect' })
    expect((submit as HTMLButtonElement).disabled).toBe(true)
    await user.type(within(dialog).getByLabelText('Reason (required)'), '  ')
    expect((submit as HTMLButtonElement).disabled).toBe(true)
    await user.type(within(dialog).getByLabelText('Reason (required)'), 'Shared account ')
    write = () => {
      status = { connected: false, disconnectedAt: '2026-12-09T11:00:00Z' }
      return json(200, status)
    }
    await user.click(submit)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(writes()[0].url.pathname).toBe('/api/admin/users/u1/step-connection/disconnect')
    expect(writes()[0].body).toEqual({ reason: 'Shared account' })
    expect(await screen.findByText('Not connected')).toBeTruthy()
  })

  it("shows the server's refusal to disconnect as it comes", async () => {
    const sentence = "The member's phone is not connected, so there is nothing to disconnect."
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('button', { name: 'Disconnect' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Reason (required)'), 'x')
    write = () => {
      status = { connected: false }
      return refusal(422, 'BUSINESS_RULE_VIOLATION', sentence)
    }
    await user.click(within(dialog).getByRole('button', { name: 'Disconnect' }))
    expect(await within(dialog).findByText(sentence)).toBeTruthy()
    // The card has caught up behind the dialog, and the refusal is still there to read.
    expect(await screen.findByText('Not connected')).toBeTruthy()
    expect(within(dialog).getByText(sentence)).toBeTruthy()
  })
})

describe('the test feed', () => {
  it('is offered only while the test feed is on', async () => {
    render()
    await screen.findByText('Connected')
    expect(screen.queryByRole('button', { name: 'Enter test steps' })).toBeNull()
  })

  it('enters steps, says what became of them and shows the day', async () => {
    settings = { ...SETTINGS, provider: 'simulated', simulated: true }
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('button', { name: 'Enter test steps' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/A test tool/)).toBeTruthy()
    await user.type(within(dialog).getByLabelText('Steps'), '6200')
    await user.type(within(dialog).getByLabelText('Source name (optional)'), 'live-check-phone')
    write = () =>
      json(200, {
        outcome: 'APPLIED',
        day: day({ earnState: 'CLAIMABLE', claimBy: '2026-12-10T15:36:00Z' }),
      })
    await user.click(within(dialog).getByRole('button', { name: 'Enter steps' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].url.pathname).toBe('/api/admin/steps/simulated-readings')
    expect(writes()[0].body).toEqual({
      userId: 'u1',
      date: TODAY,
      steps: 6200,
      sourceId: 'live-check-phone',
    })
    const status = await within(dialog).findByRole('status')
    expect(within(status).getByText('Counted')).toBeTruthy()
    expect(within(status).getByText(/6,200 of 5,000 steps — goal day/)).toBeTruthy()
  })

  it("is offered beside members' phones when the feed is on too", async () => {
    settings = { ...SETTINGS, provider: 'device', simulated: true }
    render()
    expect(await screen.findByRole('button', { name: 'Enter test steps' })).toBeTruthy()
  })

  it('shows the 400 for a time too far ahead as it comes', async () => {
    settings = { ...SETTINGS, provider: 'device', simulated: true }
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('button', { name: 'Enter test steps' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Steps'), '100')
    const sentence = 'A reading cannot be measured more than five minutes from now.'
    write = () => refusal(400, 'VALIDATION_FAILED', sentence)
    await user.click(within(dialog).getByRole('button', { name: 'Enter steps' }))
    expect(await within(dialog).findByText(sentence)).toBeTruthy()
  })

  it('shows the 422 when the provider is not simulated', async () => {
    settings = { ...SETTINGS, provider: 'simulated', simulated: true }
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('button', { name: 'Enter test steps' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Steps'), '100')
    write = () => refusal(422, 'BUSINESS_RULE_VIOLATION', 'The step provider is not simulated.')
    await user.click(within(dialog).getByRole('button', { name: 'Enter steps' }))
    expect(await within(dialog).findByText('The step provider is not simulated.')).toBeTruthy()
  })
})
