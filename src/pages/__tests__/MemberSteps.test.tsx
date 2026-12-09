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
let write: (path: string) => Response

beforeEach(() => {
  resetFetch()
  permissions = ALL
  settings = SETTINGS
  daysList = [day({})]
  readingsList = []
  write = () => json(200, { correction: { reversalOutcome: 'NOT_CLAIMED' }, day: day({}) })
  respondWith((call) => {
    const path = call.url.pathname
    if (call.method !== 'GET') return write(path)
    if (path === '/api/admin/profile')
      return json(200, { id: 'a', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    if (path === '/api/admin/steps/settings') return json(200, settings)
    if (path.endsWith('/step-status'))
      return json(200, {
        connected: true,
        lastDataAt: '2026-12-09T10:00:00Z',
        currentStreak: 2,
        longestStreak: 5,
        lastGoalDay: '2026-12-09',
      })
    if (path.endsWith('/step-days')) return page(daysList)
    if (path.endsWith('/step-readings')) return json(200, readingsList)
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

describe('the test feed', () => {
  it('is offered only while the provider is simulated', async () => {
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
