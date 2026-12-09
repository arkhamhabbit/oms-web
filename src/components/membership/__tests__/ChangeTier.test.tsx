import { calls, json, refusal, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { MemberTierCard } from '@/components/membership/MemberTierCard'
import { tierChangeSentence } from '@/lib/membership'

installRadixPolyfills()

const LADDER = [
  { code: 'SPROUT', name: 'Sprout', rank: 1 },
  { code: 'ACTIVE', name: 'Active', rank: 2 },
  { code: 'GROWTH', name: 'Growth', rank: 3 },
  { code: 'TITAN', name: 'Titan', rank: 4 },
]

const tierState = (code: string, version: number) => ({
  userId: 'u1',
  provisioned: true,
  version,
  tier: {
    tierCode: code,
    tierName: LADDER.find((t) => t.code === code)!.name,
    rank: LADDER.find((t) => t.code === code)!.rank,
  },
})

let permissions: string[]
let current: ReturnType<typeof tierState>
let post: () => Response

beforeEach(() => {
  resetFetch()
  permissions = ['membership.read', 'membership.tier.set']
  current = tierState('SPROUT', 5)
  post = () => json(200, tierState('GROWTH', 6))
  respondWith((call) => {
    const path = call.url.pathname
    if (path === '/api/admin/profile') {
      return json(200, { id: 'a', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    }
    if (path === '/api/admin/membership/versions/effective') {
      return json(200, { tiers: LADDER })
    }
    if (path === '/api/admin/membership/users/u1/tier' && call.method === 'POST') {
      return post()
    }
    if (path === '/api/admin/membership/users/u1/tier') {
      return json(200, current)
    }
    if (path === '/api/admin/membership/users/u1/tier/history') {
      return json(200, {
        content: [
          {
            id: 'h1',
            reason: 'ADMIN_SET',
            fromCode: 'SPROUT',
            toCode: 'ACTIVE',
            actorName: 'Ops Admin',
            note: 'Tester account',
            at: '2026-12-09T08:00:00Z',
          },
        ],
        totalElements: 1,
        totalPages: 1,
      })
    }
    return json(200, {})
  })
})

function render() {
  rtlRender(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemberTierCard userId="u1" />
    </QueryClientProvider>
  )
}

async function open() {
  const user = userEvent.setup()
  render()
  await user.click(await screen.findByRole('button', { name: 'Change tier' }))
  return { user, dialog: await screen.findByRole('dialog') }
}

const writes = () => calls.filter((c) => c.method === 'POST')

describe('Change tier', () => {
  it('is shown only with membership.tier.set', async () => {
    permissions = ['membership.read']
    render()
    await screen.findByText('Current tier')
    expect(screen.queryByRole('button', { name: 'Change tier' })).not.toBeInTheDocument()
  })

  it('names the tiers a rise passes, and offers every tier but the one held', async () => {
    const { user, dialog } = await open()
    expect(dialog).toHaveTextContent('The usual rules carry on from this tier')
    await user.click(within(dialog).getByRole('combobox', { name: 'New tier' }))
    expect(screen.queryByRole('option', { name: 'Sprout' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('option', { name: 'Growth' }))
    expect(dialog).toHaveTextContent(
      'Moving a member up counts as reaching every tier on the way — they will be given the tier rewards of Active, Growth.'
    )
    expect(dialog).not.toHaveTextContent('Rewards they already hold are kept.')
  })

  it('says rewards already held are kept for a lowering', () => {
    expect(
      tierChangeSentence(LADDER, { rank: 3 }, { code: 'ACTIVE', name: 'Active', rank: 2 })
    ).toBe('Rewards they already hold are kept.')
  })

  it('needs a reason, then sends the code, the reason and the version read', async () => {
    const { user, dialog } = await open()
    await user.click(within(dialog).getByRole('combobox', { name: 'New tier' }))
    await user.click(await screen.findByRole('option', { name: 'Growth' }))
    const confirm = within(dialog).getByRole('button', { name: 'Change tier' })
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Reason (required)'), 'Tester account')
    await user.click(confirm)
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].body).toEqual({ tierCode: 'GROWTH', reason: 'Tester account', version: 5 })
  })

  it("shows the server's 422 sentence as it comes", async () => {
    post = () =>
      refusal(
        422,
        'BUSINESS_RULE_VIOLATION',
        'Their earnings this cycle already qualify them for Active.'
      )
    const { user, dialog } = await open()
    await user.click(within(dialog).getByRole('combobox', { name: 'New tier' }))
    await user.click(await screen.findByRole('option', { name: 'Growth' }))
    await user.type(within(dialog).getByLabelText('Reason (required)'), 'Why')
    await user.click(within(dialog).getByRole('button', { name: 'Change tier' }))
    expect(
      await screen.findByText('Their earnings this cycle already qualify them for Active.')
    ).toBeInTheDocument()
  })

  it('on a 409 re-reads, keeps the dialog open and the reason typed', async () => {
    post = () => refusal(409, 'VERSION_CONFLICT', 'The record changed.')
    const { user, dialog } = await open()
    await user.click(within(dialog).getByRole('combobox', { name: 'New tier' }))
    await user.click(await screen.findByRole('option', { name: 'Growth' }))
    await user.type(within(dialog).getByLabelText('Reason (required)'), 'Keep me')
    const reads = calls.filter(
      (c) => c.url.pathname.endsWith('/users/u1/tier') && c.method === 'GET'
    ).length
    current = tierState('ACTIVE', 6)
    await user.click(within(dialog).getByRole('button', { name: 'Change tier' }))
    expect(
      await screen.findByText(
        "This member's tier changed while you were looking. Check it and try again."
      )
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Reason (required)')).toHaveValue('Keep me')
    await waitFor(() =>
      expect(
        calls.filter((c) => c.url.pathname.endsWith('/users/u1/tier') && c.method === 'GET').length
      ).toBeGreaterThan(reads)
    )
  })

  it('shows who set a tier by hand and why in the history', async () => {
    render()
    expect(await screen.findByText('Set by hand')).toBeInTheDocument()
    expect(screen.getByText('By Ops Admin — Tester account')).toBeInTheDocument()
  })
})
