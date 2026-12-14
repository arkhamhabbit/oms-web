import { calls, json, refusal, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import { BreadcrumbProvider } from '@/layouts/breadcrumb-context'
import RewardDetailPage from '@/pages/RewardDetailPage'
import StepsPage from '@/pages/StepsPage'
import { formatDateTime } from '@/lib/dates'
import { endUsedByWarning, usedByText } from '@/lib/steps'

installRadixPolyfills()

const PAGE = (content: unknown[]) =>
  json(200, { content, totalElements: content.length, totalPages: 1, page: 0, size: 20 })

const SETTINGS = {
  enabled: false,
  switchVersion: 1,
  provider: 'none',
  simulated: false,
  inEffect: {
    id: 'v1',
    dailyGoalSteps: 5000,
    goalBits: 40,
    goalCarrotsMinor: 0,
    claimHours: 24,
    lateDays: 2,
    plausibleMaxSteps: 100000,
    correctionDays: 30,
    effectiveDate: '2026-12-01',
  },
}
const M7 = {
  id: 'm7',
  dayCount: 7,
  rewardId: 'r1',
  rewardName: 'Week streak',
  rewardStatus: 'ACTIVE',
  paid: 4,
  missed: 0,
  version: 2,
}
const M2 = {
  id: 'm2',
  dayCount: 2,
  rewardId: 'r2',
  rewardName: 'Two day',
  rewardStatus: 'ENDED',
  paid: 1,
  missed: 3,
  version: 5,
}
const GRANT_ONLY = [
  { id: 'r1', name: 'Week streak', status: 'ACTIVE', distribution: 'GRANT_ONLY' },
  { id: 'r3', name: 'Month streak', status: 'ACTIVE', distribution: 'GRANT_ONLY' },
]
const AWARDS = [
  {
    id: 'a1',
    userId: 'u1',
    memberName: 'Asha',
    memberMobile: '+919999900001',
    status: 'PAID',
    reachedAt: '2026-12-09T10:00:00Z',
    paidAt: '2026-12-09T10:00:01Z',
  },
  {
    id: 'a2',
    userId: 'u2',
    memberMobile: '+919999900002',
    status: 'MISSED',
    reachedAt: '2026-12-09T11:00:00Z',
    missReason: 'REWARD_ENDED',
    missMessage: 'The reward has ended.',
  },
  { id: 'a3', userId: 'u3', status: 'CANCELLED', reachedAt: '2026-12-09T12:00:00Z' },
]

let permissions = ['steps.read', 'steps.write', 'rewards.read', 'rewards.publish']
let milestones: unknown[] = [M2, M7]
let write: (path: string, method: string) => Response
let reward: Record<string, unknown>

beforeEach(() => {
  resetFetch()
  permissions = ['steps.read', 'steps.write', 'rewards.read', 'rewards.publish']
  milestones = [M2, M7]
  reward = {
    id: 'r1',
    name: 'Week streak',
    kind: 'BITS',
    bitsAmount: 5,
    status: 'ACTIVE',
    version: 3,
    distribution: 'GRANT_ONLY',
    milestoneDayCounts: [7],
  }
  write = () => json(200, M7)
  respondWith((call) => {
    const path = call.url.pathname
    if (call.method !== 'GET') {
      return write(path, call.method)
    }
    if (path === '/api/admin/profile') {
      return json(200, { id: 'a', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    }
    if (path === '/api/admin/steps/settings') return json(200, SETTINGS)
    if (path === '/api/admin/steps/settings/versions') return json(200, [])
    if (path === '/api/admin/steps/milestones') return json(200, milestones)
    if (path.endsWith('/awards')) {
      const status = call.url.searchParams.get('status')
      return PAGE(AWARDS.filter((a) => !status || a.status === status))
    }
    if (path === '/api/admin/rewards') return PAGE(GRANT_ONLY)
    if (path === '/api/admin/rewards/r1') return json(200, reward)
    return json(404, {})
  })
})

function render(element = <StepsPage />, path = '/steps') {
  const router = createMemoryRouter(
    [
      { path: '/steps', element },
      { path: '/rewards/:id', element },
    ],
    { initialEntries: [path] }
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
}

const writes = () => calls.filter((c) => c.method !== 'GET')

async function openMilestones() {
  const user = userEvent.setup()
  render()
  await user.click(await screen.findByRole('tab', { name: 'Streak milestones' }))
  await screen.findByText('Week streak')
  return user
}

describe('milestone wording', () => {
  it('names the milestones a reward is used by', () => {
    expect(usedByText([7])).toBe('Used by the 7-day milestone')
    expect(usedByText([7, 3])).toBe('Used by the 3-day and 7-day milestones')
    expect(usedByText([])).toBe('')
    expect(endUsedByWarning([7])).toBe(
      'Used by the 7-day milestone. Members reaching it will be recorded as missed until you give it another reward.'
    )
  })
})

describe('the milestones tab', () => {
  it('lists the ladder by day count with paid and missed, and marks an ended reward', async () => {
    await openMilestones()
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).getByText('2 days')).toBeTruthy()
    expect(within(rows[1]).getByText('Ended')).toBeTruthy()
    expect(
      within(rows[1]).getByText(
        'Its reward is ended — members reaching it are recorded as missed until you give it another reward.'
      )
    ).toBeTruthy()
    expect(within(rows[2]).getByText('7 days')).toBeTruthy()
    expect(within(rows[2]).queryByText(/Its reward is ended/)).toBeNull()
    expect(screen.getByText(/Each member is paid a milestone once, ever/)).toBeTruthy()
  })

  it('offers only active hand-or-milestone rewards, says why, and adds one', async () => {
    const user = await openMilestones()
    await user.click(screen.getByRole('button', { name: 'Add milestone' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/must be 'given by hand or milestone only'/)).toBeTruthy()
    expect(within(dialog).getByRole('link', { name: 'Create a reward' }).getAttribute('href')).toBe(
      '/rewards/new'
    )
    const rewardCall = calls.find((c) => c.url.pathname === '/api/admin/rewards')!
    expect(rewardCall.url.searchParams.get('status')).toBe('ACTIVE')
    expect(rewardCall.url.searchParams.get('distribution')).toBe('GRANT_ONLY')
    await user.type(within(dialog).getByLabelText('Streak (days)'), '30')
    await user.click(within(dialog).getByRole('combobox', { name: 'Reward' }))
    await user.click(await screen.findByRole('option', { name: 'Month streak' }))
    write = () => json(200, { ...M7, dayCount: 30 })
    await user.click(within(dialog).getByRole('button', { name: 'Add milestone' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].method).toBe('POST')
    expect(writes()[0].body).toEqual({ dayCount: 30, rewardId: 'r3' })
  })

  it('warns only when the day count changes, and sends the version it read', async () => {
    const user = await openMilestones()
    await user.click(screen.getAllByRole('button', { name: 'Edit' })[1])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByText(/Members count towards this milestone from now/)).toBeNull()
    const days = within(dialog).getByLabelText('Streak (days)')
    await user.clear(days)
    await user.type(days, '10')
    expect(
      within(dialog).getByText(
        'Members count towards this milestone from now. Anyone already past 10 days gets it the next time their streak reaches 10.'
      )
    ).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].method).toBe('PUT')
    expect(writes()[0].body).toEqual({ dayCount: 10, rewardId: 'r1', name: null, version: 2 })
  })

  it("shows the server's 422 sentence as it comes", async () => {
    const user = await openMilestones()
    await user.click(screen.getByRole('button', { name: 'Add milestone' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Streak (days)'), '7')
    await user.click(within(dialog).getByRole('combobox', { name: 'Reward' }))
    await user.click(await screen.findByRole('option', { name: 'Week streak' }))
    write = () => refusal(422, 'BUSINESS_RULE_VIOLATION', 'A milestone for 7 days already exists.')
    await user.click(within(dialog).getByRole('button', { name: 'Add milestone' }))
    expect(await within(dialog).findByText('A milestone for 7 days already exists.')).toBeTruthy()
  })

  it("shows a milestone's name, and adds one with a name", async () => {
    milestones = [M2, { ...M7, name: '1 Week Streak' }]
    const user = await openMilestones()
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).getByText('—')).toBeTruthy()
    expect(within(rows[2]).getByText('1 Week Streak')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Add milestone' }))
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByText(
        "Shown to members in place of '7-day streak', for example '1 Week Streak'."
      )
    ).toBeTruthy()
    await user.type(within(dialog).getByLabelText('Streak (days)'), '30')
    const name = within(dialog).getByLabelText('Name (optional)')
    expect(name.getAttribute('maxlength')).toBe('40')
    await user.type(name, '  One Month  ')
    await user.click(within(dialog).getByRole('combobox', { name: 'Reward' }))
    await user.click(await screen.findByRole('option', { name: 'Month streak' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add milestone' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].body).toEqual({ dayCount: 30, rewardId: 'r3', name: 'One Month' })
  })

  it("clears a name by saving it blank, and shows the server's refusal of one", async () => {
    milestones = [M2, { ...M7, name: '1 Week Streak' }]
    const user = await openMilestones()
    await user.click(screen.getAllByRole('button', { name: 'Edit' })[1])
    const dialog = await screen.findByRole('dialog')
    const name = within(dialog).getByLabelText('Name (optional)') as HTMLInputElement
    expect(name.value).toBe('1 Week Streak')
    await user.clear(name)
    write = () =>
      refusal(400, 'VALIDATION_FAILED', 'Some fields are wrong.', [
        { field: 'name', message: 'That name will not do.' },
      ] as never)
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByText(/That name will not do\./)).toBeTruthy()
    expect(writes()[0].body).toEqual({ dayCount: 7, rewardId: 'r1', name: null, version: 2 })
  })

  it('keeps a removed milestone out of the table and lists it below, read-only', async () => {
    const gone = {
      ...M7,
      id: 'm30',
      dayCount: 30,
      name: 'One Month',
      rewardName: 'Month streak',
      paid: 2,
      removedAt: '2026-12-14T16:00:17Z',
      removedByName: 'Operator',
    }
    milestones = [M2, M7, gone]
    const user = await openMilestones()
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(within(table).queryByText('30 days')).toBeNull()
    expect(within(table).getAllByRole('button', { name: 'Edit' })).toHaveLength(2)
    expect(within(table).getAllByRole('button', { name: 'Remove' })).toHaveLength(2)

    const list = screen.getByRole('list', { name: 'Removed milestones' })
    expect(within(list).getByText('30 days')).toBeTruthy()
    expect(list.textContent).toContain('One Month')
    expect(list.textContent).toContain(
      `Removed by Operator on ${formatDateTime('2026-12-14T16:00:17Z')} · Paid 2`
    )
    expect(within(list).queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(within(list).queryByRole('button', { name: 'Remove' })).toBeNull()
    await user.click(within(list).getByRole('button', { name: 'Awards' }))
    expect(await screen.findByText('Awards — the 30-day milestone')).toBeTruthy()
  })

  it('has no Removed list when none are removed, and says so when none are live', async () => {
    const user = userEvent.setup()
    milestones = [{ ...M7, removedAt: '2026-12-14T16:00:17Z', removedByName: null }]
    render()
    await user.click(await screen.findByRole('tab', { name: 'Streak milestones' }))
    expect(await screen.findByText('No milestones yet.')).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Removed milestones' })).toBeTruthy()
    cleanup()
    milestones = [M7]
    await openMilestones()
    expect(screen.queryByRole('list', { name: 'Removed milestones' })).toBeNull()
  })

  it('confirms a removal with what happens to the owed', async () => {
    const user = await openMilestones()
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[1])
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByText(
        "Members who were owed this milestone's reward and have not received it will not get it."
      )
    ).toBeTruthy()
    expect(writes()).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Remove milestone' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].method).toBe('DELETE')
    expect(writes()[0].url.searchParams.get('version')).toBe('2')
  })

  it('shows awards with the server sentence for a miss, and filters by status', async () => {
    const user = await openMilestones()
    await user.click(screen.getAllByRole('button', { name: 'Awards' })[1])
    expect(await screen.findByText('The reward has ended.')).toBeTruthy()
    expect(await screen.findByText('Asha')).toBeTruthy()
    expect(screen.getByText('+919999900002')).toBeTruthy()
    expect(screen.getByText('a former member')).toBeTruthy()
    expect(screen.queryByText('u3')).toBeNull()
    expect(calls.some((c) => c.url.pathname.startsWith('/api/admin/users/'))).toBe(false)
    await user.click(screen.getByRole('combobox', { name: 'Filter awards by status' }))
    await user.click(await screen.findByRole('option', { name: 'Paid' }))
    await waitFor(() => expect(screen.queryByText('The reward has ended.')).toBeNull())
    expect(
      calls.some(
        (c) => c.url.pathname.endsWith('/awards') && c.url.searchParams.get('status') === 'PAID'
      )
    ).toBe(true)
  })

  it('steps.read alone sees the table and no way to change it', async () => {
    permissions = ['steps.read']
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('tab', { name: 'Streak milestones' }))
    await screen.findByText('Week streak')
    expect(screen.queryByRole('button', { name: 'Add milestone' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Awards' }).length).toBe(2)
  })
})

describe('Rewards', () => {
  it('says which milestone uses a reward, and warns before ending it', async () => {
    const user = userEvent.setup()
    render(<RewardDetailPage />, '/rewards/r1')
    expect(await screen.findByText('Used by the 7-day milestone')).toBeTruthy()
    await user.click(await screen.findByRole('button', { name: 'End' }))
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByText(
        'Used by the 7-day milestone. Members reaching it will be recorded as missed until you give it another reward.'
      )
    ).toBeTruthy()
  })

  it('has no such line for a reward no milestone uses', async () => {
    reward = { ...reward, milestoneDayCounts: [] }
    render(<RewardDetailPage />, '/rewards/r1')
    await screen.findByRole('button', { name: 'End' })
    expect(screen.queryByText(/Used by the/)).toBeNull()
  })
})
