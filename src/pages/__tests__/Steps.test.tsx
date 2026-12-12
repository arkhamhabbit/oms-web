import { calls, json, refusal, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import { BreadcrumbProvider } from '@/layouts/breadcrumb-context'
import { navItems } from '@/layouts/nav-items'
import StepsPage from '@/pages/StepsPage'
import type { SettingsVersion, StepSettings } from '@/api/steps'

installRadixPolyfills()

const ALL = ['steps.read', 'steps.write', 'steps.correct', 'steps.simulate', 'rewards.read']

const IN_EFFECT: SettingsVersion = {
  id: 'v1',
  dailyGoalSteps: 5000,
  goalBits: 40,
  goalCarrotsMinor: 0,
  claimHours: 24,
  lateDays: 2,
  plausibleMaxSteps: 100000,
  correctionDays: 30,
  currency: 'INR',
  effectiveDate: '2026-12-01',
  createdBy: 'staff-1',
  createdByName: 'Operator',
}
const SCHEDULED: SettingsVersion = {
  ...IN_EFFECT,
  id: 'v2',
  dailyGoalSteps: 1000,
  goalBits: 10,
  goalCarrotsMinor: 500,
  effectiveDate: '2026-12-10',
}
const OFF: StepSettings = {
  enabled: false,
  switchVersion: 3,
  provider: 'none',
  simulated: false,
  inEffect: IN_EFFECT,
}

let permissions = ALL
let settings: StepSettings = OFF
let versions: SettingsVersion[] = [IN_EFFECT]
let write: (path: string, method: string) => Response

beforeEach(() => {
  resetFetch()
  permissions = ALL
  settings = OFF
  versions = [IN_EFFECT]
  write = () => json(200, settings)
  respondWith((call) => {
    const path = call.url.pathname
    if (call.method !== 'GET') {
      return write(path, call.method)
    }
    if (path === '/api/admin/profile') {
      return json(200, { id: 'a', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    }
    if (path === '/api/admin/steps/settings') {
      return json(200, settings)
    }
    if (path === '/api/admin/steps/settings/versions') {
      return json(200, versions)
    }
    return json(404, {})
  })
})

function render() {
  const router = createMemoryRouter([{ path: '/steps', element: <StepsPage /> }], {
    initialEntries: ['/steps'],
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
}

const writes = () => calls.filter((c) => c.method !== 'GET')
const button = (name: string) => screen.queryByRole('button', { name })
/** The form is read-only until the signed-in member's permissions have arrived. */
async function editable(label: string) {
  const input = (await screen.findByLabelText(label)) as HTMLInputElement
  await waitFor(() => expect(input.disabled).toBe(false))
  return input
}

describe('the daily step goal page: settings', () => {
  it('sits after Rewards in the navigation, behind steps.read', () => {
    const labels = navItems.map((i) => i.label)
    expect(labels.indexOf('Daily step goal')).toBe(labels.indexOf('Rewards') + 1)
    expect(navItems.find((i) => i.label === 'Daily step goal')?.permission).toBe('steps.read')
  })

  it('says what off means, and that there is no step source', async () => {
    render()
    expect(await screen.findByText(/Off: members do not see the step goal/)).toBeTruthy()
    expect(screen.getByText(/Steps that arrive are still kept/)).toBeTruthy()
    expect(screen.getByTestId('switch-state').textContent).toBe('off')
    expect(
      screen.getByText(
        'No step source is connected, so no member can reach the goal except by a correction.'
      )
    ).toBeTruthy()
    expect(screen.queryByText(/Test feed/)).toBeNull()
  })

  it('says what on means', async () => {
    settings = { ...OFF, enabled: true }
    render()
    expect(await screen.findByText(/On: members see the step goal/)).toBeTruthy()
    expect(screen.getByTestId('switch-state').textContent).toBe('on')
  })

  const PHONES =
    "Steps come from members' own phones (Health Connect on Android, Apple Health on iPhone)."
  const USE =
    "the team can enter steps by hand from a member's page. This is never on with live payments."

  it("says steps come from members' own phones", async () => {
    settings = { ...OFF, provider: 'device' }
    render()
    expect(await screen.findByText(PHONES)).toBeTruthy()
    expect(screen.queryByText(/Test feed/)).toBeNull()
    expect(screen.queryByText(/No step source is connected/)).toBeNull()
  })

  it('says the test feed is also on beside phones', async () => {
    settings = { ...OFF, provider: 'device', simulated: true }
    render()
    expect(await screen.findByText(PHONES)).toBeTruthy()
    expect(screen.getByText(`Test feed is also on: ${USE}`)).toBeTruthy()
  })

  it('says the test feed is on, and phones cannot connect, when it is the only source', async () => {
    settings = { ...OFF, provider: 'simulated', simulated: true }
    render()
    expect(await screen.findByText(`Test feed is on: ${USE}`)).toBeTruthy()
    expect(screen.getByText("Members' phones cannot connect on this server.")).toBeTruthy()
    expect(screen.queryByText(PHONES)).toBeNull()
    expect(screen.queryByText(/No step source is connected/)).toBeNull()
  })

  it('shows what is in effect with a line of explanation for each value', async () => {
    render()
    expect(await screen.findByText('In effect today')).toBeTruthy()
    expect(screen.getAllByText(/Hours a member has to claim the earn/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('₹0.00').length).toBeGreaterThan(0)
    expect(
      screen.getAllByText('How many days back the team may add or remove a goal day.').length
    ).toBeGreaterThan(0)
  })

  it('says a goal that earns nothing still counts for the streak', async () => {
    settings = { ...OFF, inEffect: { ...IN_EFFECT, goalBits: 0, goalCarrotsMinor: 0 } }
    render()
    expect(
      (await screen.findAllByText(/Reaching the goal will earn nothing; it still counts/)).length
    ).toBeGreaterThan(0)
  })

  it('always says a change starts tomorrow, and a scheduled one is replaced', async () => {
    settings = { ...OFF, scheduled: SCHEDULED }
    render()
    expect(
      await screen.findByText(
        'This starts tomorrow (India time). Today and earlier days keep the goal and earn they had.'
      )
    ).toBeTruthy()
    expect(screen.getAllByText(/Starting 10 Dec 2026/).length).toBeGreaterThan(0)
    expect(screen.getByText(/already scheduled; saving replaces it/)).toBeTruthy()
    // the form starts from the scheduled version
    expect((screen.getByLabelText('Goal (steps)') as HTMLInputElement).value).toBe('1000')
  })

  it('sends all seven values, rupees as paise', async () => {
    render()
    const user = userEvent.setup()
    const goal = await editable('Goal (steps)')
    await user.clear(goal)
    await user.type(goal, '7500')
    const carrots = screen.getByLabelText('Carrots earned (₹)')
    await user.clear(carrots)
    await user.type(carrots, '2.50')
    write = () => json(200, { ...OFF, scheduled: SCHEDULED })
    await user.click(button('Save')!)
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].method).toBe('PUT')
    expect(writes()[0].body).toEqual({
      dailyGoalSteps: 7500,
      goalBits: 40,
      goalCarrotsMinor: 250,
      claimHours: 24,
      lateDays: 2,
      plausibleMaxSteps: 100000,
      correctionDays: 30,
    })
  })

  it('does not send a value that is not a whole number', async () => {
    render()
    const user = userEvent.setup()
    const goal = await editable('Goal (steps)')
    await user.clear(goal)
    await user.type(goal, '12.5')
    expect(screen.getByText('Enter a whole number.')).toBeTruthy()
    expect((button('Save') as HTMLButtonElement).disabled).toBe(true)
  })

  it("shows the server's refusal and its field errors beside the field", async () => {
    render()
    const user = userEvent.setup()
    await editable('Goal (steps)')
    write = () =>
      refusal(400, 'VALIDATION_FAILED', 'The settings are not valid.', [
        { field: 'claimHours', message: 'must be at most 720' },
      ] as never)
    await user.click(button('Save')!)
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getAllByText(/must be at most 720/).length).toBeGreaterThan(0)
  })

  it('lists the versions, newest first, with who made them', async () => {
    versions = [SCHEDULED, IN_EFFECT]
    render()
    const history = (await screen.findByText('History')).closest('div[class*="card"], div')!
    expect(history).toBeTruthy()
    const rows = await screen.findAllByRole('row')
    expect(within(rows[1]).getByText('10 Dec 2026')).toBeTruthy()
    expect(within(rows[2]).getByText('1 Dec 2026')).toBeTruthy()
    expect(within(rows[1]).getByText('Operator')).toBeTruthy()
  })

  it('says "a former team member" when the name is null, and never shows the id', async () => {
    versions = [{ ...IN_EFFECT, createdBy: 'staff-gone', createdByName: null }]
    render()
    const rows = await screen.findAllByRole('row')
    expect(within(rows[1]).getByText('a former team member')).toBeTruthy()
    expect(screen.queryByText(/staff-gone/)).toBeNull()
  })
})

describe('the switch', () => {
  it('names who last changed the switch', async () => {
    settings = {
      ...OFF,
      switchChangedAt: '2026-12-09T09:00:00Z',
      switchChangedBy: 'staff-1',
      switchChangedByName: 'Operator',
    }
    render()
    expect(await screen.findByText(/by Operator\./)).toBeTruthy()
  })

  it('says a former team member when the switch name is null', async () => {
    settings = {
      ...OFF,
      switchChangedAt: '2026-12-09T09:00:00Z',
      switchChangedBy: 'staff-1',
      switchChangedByName: null,
    }
    render()
    expect(await screen.findByText(/by a former team member\./)).toBeTruthy()
    expect(screen.queryByText(/staff-1/)).toBeNull()
  })

  it('asks first, says it takes effect at once, then sends the version it read', async () => {
    render()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Turn on' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('This takes effect at once.')).toBeTruthy()
    expect(writes()).toHaveLength(0)
    write = () => json(200, { ...OFF, enabled: true, switchVersion: 4 })
    await user.click(within(dialog).getByRole('button', { name: 'Turn on' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].url.pathname).toBe('/api/admin/steps/settings/switch')
    expect(writes()[0].body).toEqual({ enabled: true, version: 3 })
  })

  it('turning off says nothing can be claimed', async () => {
    settings = { ...OFF, enabled: true }
    render()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Turn off' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/nothing can be claimed/)).toBeTruthy()
  })

  it('handles a version conflict by asking to reload (D2.24)', async () => {
    render()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Turn on' }))
    write = () => refusal(409, 'VERSION_CONFLICT', 'stale')
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Turn on' })
    )
    expect(await screen.findByText(/changed by someone else/)).toBeTruthy()
  })
})

describe('permissions', () => {
  it('steps.read alone sees the page and no way to change anything', async () => {
    permissions = ['steps.read']
    render()
    await screen.findByText('In effect today')
    expect(button('Turn on')).toBeNull()
    expect(button('Save')).toBeNull()
    expect((screen.getByLabelText('Goal (steps)') as HTMLInputElement).disabled).toBe(true)
  })
})
