import { calls, json, refusal, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import { BreadcrumbProvider } from '@/layouts/breadcrumb-context'
import { navItems } from '@/layouts/nav-items'
import RewardsPage from '@/pages/RewardsPage'
import RewardFormPage from '@/pages/RewardFormPage'
import RewardDetailPage from '@/pages/RewardDetailPage'
import { MemberRewardsCard } from '@/components/rewards/MemberRewardsCard'
import { RewardProductLine } from '@/components/rewards/RewardText'
import { givesText, plainSummary, requestOf, formOf, summaryPieces, whoText } from '@/lib/rewards'
import type { Reward } from '@/api/rewards'

installRadixPolyfills()

const ALL = [
  'rewards.read',
  'rewards.write',
  'rewards.publish',
  'rewards.grant',
  'membership.read',
  'identity.user.read',
  'audit.read',
]
const TIERS = [
  { code: 'SPROUT', name: 'Sprout' },
  { code: 'ACTIVE', name: 'Active' },
]
const names = (code: string) => TIERS.find((t) => t.code === code)?.name ?? code

const BITS: Reward = {
  id: 'r1',
  name: 'Welcome up',
  description: '',
  kind: 'BITS',
  bitsAmount: 250,
  claimCostBits: 0,
  distribution: 'TIER_REACHED',
  tierCodes: ['ACTIVE'],
  claimWithinDays: 7,
  status: 'DRAFT',
  version: 2,
  counts: { handedOut: 0, newCount: 0, claimed: 0, used: 0, expired: 0, revoked: 0 },
  notes: [],
}

const HELD = {
  id: 'm1',
  rewardId: 'r1',
  rewardName: 'Welcome up',
  userId: 'u1',
  memberName: 'Test Member',
  memberMobile: '+919999900001',
  kind: 'BITS',
  bitsAmount: 250,
  status: 'NEW',
  source: 'ADMIN_GRANT',
  grantedAt: '2026-12-08T10:00:00Z',
  version: 4,
}

let permissions = ALL
let reward: Reward = BITS
let holders: Record<string, unknown>[] = []
let list: Reward[] = [BITS]
let batches: Record<string, unknown>[] = []
let batchReads = 0
let write: (path: string) => Response

const page = (content: unknown[]) =>
  json(200, { content, totalElements: content.length, totalPages: 1, page: 0, size: 20 })

beforeEach(() => {
  resetFetch()
  permissions = ALL
  reward = BITS
  holders = [HELD, { ...HELD, id: 'm2', status: 'USED' }]
  list = [BITS]
  batches = []
  batchReads = 0
  write = () => json(200, reward)
  respondWith((call) => {
    const path = call.url.pathname
    if (call.method !== 'GET') {
      return write(path)
    }
    if (path === '/api/admin/profile') {
      return json(200, { id: 'a', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    }
    if (path === '/api/admin/membership/versions/effective') {
      return json(200, { tiers: TIERS })
    }
    if (path === '/api/admin/rewards') {
      return page(list)
    }
    if (path === '/api/admin/rewards/r1') {
      return json(200, reward)
    }
    if (path === '/api/admin/rewards/r1/holders' || path === '/api/admin/users/u1/rewards') {
      return page(holders)
    }
    if (path === '/api/admin/reward-grant-batches') {
      batchReads += 1
      // The first read finds the grant running; the next finds it finished.
      return page(batches.length > 1 ? [batches[batchReads > 1 ? 1 : 0]] : batches)
    }
    if (path === '/api/admin/users') {
      return page([{ id: 'u1', name: 'Test Member', mobile: '+919999900001' }])
    }
    return page([])
  })
})

function render(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/rewards', element: <RewardsPage /> },
      { path: '/rewards/new', element: <RewardFormPage /> },
      { path: '/rewards/:id', element: <RewardDetailPage /> },
      { path: '/rewards/:id/edit', element: <RewardFormPage /> },
      { path: '/member', element: <MemberRewardsCard userId="u1" name="Test Member" /> },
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
  return router
}

const writes = () => calls.filter((c) => c.method !== 'GET')
const button = (name: string) => screen.queryByRole('button', { name })

describe('reward wording', () => {
  it('says what each kind gives', () => {
    expect(givesText(BITS)).toBe('250 Bits')
    expect(givesText({ kind: 'CARROTS', carrotsMinor: 2000 })).toBe('₹20 Carrots')
    expect(
      givesText({ kind: 'PRODUCT', productQuantity: 1, productUnitPriceMinor: 0 }, 'Oats')
    ).toBe('Free: Oats × 1')
    expect(
      givesText({ kind: 'PRODUCT', productQuantity: 1, productUnitPriceMinor: 100 }, 'Oats')
    ).toBe('₹1 deal: Oats')
    expect(givesText({ kind: 'DISCOUNT', discountPercent: 20 })).toBe('20% off one order')
  })

  it('says who gets it for each distribution', () => {
    expect(whoText(BITS, names)).toBe('On reaching Active')
    expect(whoText({ distribution: 'OPEN', tierCodes: ['SPROUT', 'ACTIVE'] }, names)).toBe(
      'Open to Sprout, Active'
    )
    expect(whoText({ distribution: 'GRANT_ONLY' }, names)).toBe('Granted by hand')
  })

  it('sums a reward up in one sentence', () => {
    expect(plainSummary(summaryPieces(BITS, names))).toBe(
      'Members who reach Active get 250 Bits, free to claim, within 7 days.'
    )
    expect(
      plainSummary(
        summaryPieces(
          { ...BITS, distribution: 'OPEN', claimCostBits: 100, perMemberLimit: 1 },
          names
        )
      )
    ).toBe('Members in Active can claim 250 Bits, for 100 Bits, once each, while it is on.')
  })

  it('sends only the fields of the kind and distribution', () => {
    const stale = {
      ...formOf(undefined),
      kind: 'CARROTS' as const,
      carrotsMinor: 2050,
      bits: '9',
      percent: '10',
      variantId: 'v',
      useDays: '3',
      distribution: 'GRANT_ONLY' as const,
      tierCodes: ['ACTIVE'],
      claimDays: '7',
      name: 'x',
    }
    const sent = JSON.parse(JSON.stringify(requestOf(stale, undefined)))
    expect(sent).toEqual({
      kind: 'CARROTS',
      carrotsMinor: 2050,
      claimCostBits: 0,
      distribution: 'GRANT_ONLY',
      claimWithinDays: 7,
      name: 'x',
      description: '',
    })
  })
})

describe('rewards list and navigation', () => {
  it('is gated by rewards.read in the side navigation', () => {
    expect(navItems.find((i) => i.to === '/rewards')?.permission).toBe('rewards.read')
  })

  it('shows each reward in words', async () => {
    render('/rewards')
    const row = (await screen.findByText('On reaching Active')).closest('tr')!
    expect(within(row).getByRole('link', { name: 'Welcome up' })).toBeInTheDocument()
    expect(within(row).getByText('On reaching Active')).toBeInTheDocument()
    expect(within(row).getByText('Draft')).toBeInTheDocument()
    expect(within(row).getByText('Free')).toBeInTheDocument()
  })

  it('explains a reward when there are none, with New only for a writer', async () => {
    list = []
    permissions = ['rewards.read']
    render('/rewards')
    expect(await screen.findByText('No rewards yet')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /New reward/ })).not.toBeInTheDocument()
  })
})

describe('reward form', () => {
  it('sends rupees as paise, and shows a server field error beside its field', async () => {
    write = () =>
      refusal(400, 'VALIDATION_FAILED', 'Some fields are wrong.', [
        { field: 'claimWithinDays', message: 'Say how many days.' },
      ] as never)
    const user = userEvent.setup()
    render('/rewards/new')
    await user.click(await screen.findByRole('radio', { name: 'Carrots' }))
    await user.type(screen.getByLabelText('Carrots given (₹)'), '20.50')
    await user.click(screen.getByRole('radio', { name: 'Only when granted by hand' }))
    await user.type(screen.getByLabelText('Name'), 'Thanks')
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByText('Say how many days.')).toBeInTheDocument()
    expect(writes()[0].body).toMatchObject({ kind: 'CARROTS', carrotsMinor: 2050 })
    expect(writes()[0].body).not.toHaveProperty('bitsAmount')
    expect(screen.getByTestId('reward-summary')).toHaveTextContent('₹20.50 Carrots')
  })

  it('has no notice that a product or discount cannot be switched on', async () => {
    const user = userEvent.setup()
    render('/rewards/new')
    await user.click(await screen.findByRole('radio', { name: 'A discount' }))
    expect(screen.queryByText(/cannot be switched on until/)).not.toBeInTheDocument()
  })

  it('sends the discount limit in paise, and says it in the summary', async () => {
    const user = userEvent.setup()
    render('/rewards/new')
    await user.click(await screen.findByRole('radio', { name: 'A discount' }))
    await user.type(screen.getByLabelText('Percent off'), '20')
    await user.type(screen.getByLabelText('Up to (₹, optional)'), '200')
    await user.type(screen.getByLabelText('Name'), 'Twenty')
    expect(screen.getByTestId('reward-summary')).toHaveTextContent('20% off one order, up to ₹200')
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].body).toMatchObject({
      kind: 'DISCOUNT',
      discountPercent: 20,
      discountLimitMinor: 20000,
    })
  })

  it('freezes the discount limit once the reward is on', async () => {
    reward = {
      ...BITS,
      kind: 'DISCOUNT',
      discountPercent: 10,
      discountLimitMinor: 5000,
      status: 'ACTIVE',
    }
    render('/rewards/r1/edit')
    expect(await screen.findByLabelText('Up to (₹, optional)')).toBeDisabled()
  })

  it('shows a refusal naming the limit beside it', async () => {
    write = () =>
      refusal(400, 'VALIDATION_FAILED', 'Some fields are wrong.', [
        { field: 'discountLimitMinor', message: 'A limit must be at least ₹1.' },
      ] as never)
    const user = userEvent.setup()
    render('/rewards/new')
    await user.click(await screen.findByRole('radio', { name: 'A discount' }))
    await user.type(screen.getByLabelText('Percent off'), '20')
    await user.type(screen.getByLabelText('Name'), 'Twenty')
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByText('A limit must be at least ₹1.')).toBeInTheDocument()
  })

  it('says a product may be one that is not on sale, and that it takes real stock', async () => {
    const user = userEvent.setup()
    render('/rewards/new')
    await user.click(await screen.findByRole('radio', { name: 'A product' }))
    expect(screen.getByText(/not on sale, such as a sample/)).toBeInTheDocument()
    expect(screen.getByText(/This takes real stock/)).toBeInTheDocument()
  })

  it('freezes the terms of a reward that is on and refuses a lower cap', async () => {
    reward = { ...BITS, status: 'ACTIVE', totalCap: 50 }
    const user = userEvent.setup()
    render('/rewards/r1/edit')
    expect(await screen.findByText(/can no longer be changed/)).toBeInTheDocument()
    expect(screen.getByLabelText('Bits given')).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Open offer' })).toBeDisabled()
    expect(screen.getByLabelText('Days to claim it')).toBeDisabled()
    expect(screen.getByLabelText('Name')).toBeEnabled()
    expect(screen.getByLabelText(/Offered until/)).toBeEnabled()

    const cap = screen.getByLabelText('Total cap (optional)')
    await user.clear(cap)
    await user.type(cap, '40')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(/raised or removed, not lowered below 50/)).toBeInTheDocument()
    expect(writes()).toHaveLength(0)

    await user.clear(cap)
    await user.type(cap, '60')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].body).toMatchObject({ totalCap: 60, bitsAmount: 250, version: 2 })
  })
})

describe('reward page', () => {
  it('switches on after a dialog that repeats the summary, and shows a refusal', async () => {
    write = () => refusal(422, 'BUSINESS_RULE_VIOLATION', 'The offer end has passed.')
    const user = userEvent.setup()
    render('/rewards/r1')
    await user.click(await screen.findByRole('button', { name: 'Switch on' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('Members who reach Active get 250 Bits')
    expect(dialog).toHaveTextContent('Its terms cannot be changed after this.')
    await user.click(within(dialog).getByRole('button', { name: 'Switch on' }))
    expect(await screen.findByText('The offer end has passed.')).toBeInTheDocument()
    expect(writes()[0].body).toEqual({ version: 2 })
  })

  it.each(['PRODUCT', 'DISCOUNT'] as const)('switches a %s reward on', async (kind) => {
    reward = { ...BITS, kind, discountPercent: 20, productQuantity: 1, productUnitPriceMinor: 0 }
    const user = userEvent.setup()
    render('/rewards/r1')
    const on = await screen.findByRole('button', { name: 'Switch on' })
    expect(on).toBeEnabled()
    expect(screen.queryByText(/need order support/)).not.toBeInTheDocument()
    await user.click(on)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Switch on' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].url.pathname).toBe('/api/admin/rewards/r1/activate')
  })

  it('draws the product from the response, with no other request, and marks an archived one', async () => {
    reward = {
      ...BITS,
      kind: 'PRODUCT',
      variantId: 'v1',
      productQuantity: 1,
      productUnitPriceMinor: 0,
      product: {
        productName: 'Oat Tee',
        variantLabel: 'Large',
        skuCode: 'TEE-L',
        mrpMinor: 79900,
        archived: true,
      },
    }
    render('/rewards/r1')
    const product = await screen.findByTestId('reward-product')
    expect(product).toHaveTextContent('Oat Tee — Large')
    expect(product).toHaveTextContent('MRP ₹799')
    expect(product).toHaveTextContent('Archived')
    expect(screen.getAllByText(/Free: Oat Tee \(Large\) — archived × 1/).length).toBeGreaterThan(0)
    await waitFor(() => expect(calls.length).toBeGreaterThan(2))
    const paths = calls.map((c) => c.url.pathname)
    expect(paths.some((p) => p.includes('/pricing/') || p === '/api/admin/products')).toBe(false)
    expect(paths.some((p) => p.includes('/media/'))).toBe(false)
  })

  it("reads the History tab from the reward's history operation", async () => {
    const user = userEvent.setup()
    render('/rewards/r1')
    await user.click(await screen.findByRole('tab', { name: 'History' }))
    await waitFor(() =>
      expect(calls.map((c) => c.url.pathname)).toContain('/api/admin/rewards/r1/history')
    )
    expect(calls.map((c) => c.url.pathname)).not.toContain('/api/admin/audit-entries')
  })

  it('links a holder to the order a reward is in, without fetching the order', async () => {
    holders = [
      { ...HELD, id: 'm3', status: 'CLAIMED', orderId: 'o1', orderNumber: 'HBT_10000012' },
      { ...HELD, id: 'm4', status: 'USED', orderId: 'o2', orderNumber: 'HBT_10000013' },
    ]
    render('/rewards/r1')
    const waiting = await screen.findByRole('link', {
      name: 'In order HBT_10000012 — awaiting payment',
    })
    expect(waiting).toHaveAttribute('href', '/orders/o1')
    expect(screen.getByRole('link', { name: 'Used in order HBT_10000013' })).toHaveAttribute(
      'href',
      '/orders/o2'
    )
    expect(calls.some((c) => c.url.pathname.startsWith('/api/admin/orders'))).toBe(false)
  })

  it('ends after saying holders keep it', async () => {
    reward = { ...BITS, status: 'ACTIVE', notes: ['Tier GONE is not in the ladder.'] }
    const user = userEvent.setup()
    render('/rewards/r1')
    expect(await screen.findByText('Tier GONE is not in the ladder.')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'End' }))
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'No one new will get this reward. Members who already hold it keep it. This cannot be undone.'
    )
  })

  it('revokes only a New or Claimed row, and only with a reason', async () => {
    const user = userEvent.setup()
    render('/rewards/r1')
    await screen.findAllByText('Test Member')
    const revoke = screen.getAllByRole('button', { name: 'Revoke' })
    expect(revoke).toHaveLength(1)
    await user.click(revoke[0])
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('Bits the member spent to claim it are not returned.')
    expect(within(dialog).getByRole('button', { name: 'Revoke' })).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Reason'), 'Sent twice')
    await user.click(within(dialog).getByRole('button', { name: 'Revoke' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].url.pathname).toBe('/api/admin/member-rewards/m1/revoke')
    expect(writes()[0].body).toEqual({ reason: 'Sent twice', version: 4 })
  })

  it('grants to a member found by name', async () => {
    reward = { ...BITS, status: 'ACTIVE' }
    const user = userEvent.setup()
    render('/rewards/r1')
    await user.click(await screen.findByRole('tab', { name: 'Grant' }))
    await user.type(screen.getByLabelText('Find a member by name or mobile'), 'Test')
    await user.click(await screen.findByRole('button', { name: /Test Member/ }))
    await user.click(screen.getByRole('button', { name: 'Grant' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].url.pathname).toBe('/api/admin/rewards/r1/grants')
    expect(writes()[0].body).toEqual({ userId: 'u1' })
  })

  const running = { id: 'b', tierCode: 'ACTIVE', status: 'RUNNING', granted: 1 }

  it.each([
    [{ ...running, status: 'COMPLETED', granted: 3 }, 'Active — Finished'],
    [{ ...running, status: 'STOPPED', stopReason: 'The cap was reached.' }, 'The cap was reached.'],
  ])(
    'polls a tier grant until it is no longer running',
    async (end, expected) => {
      reward = { ...BITS, status: 'ACTIVE', counts: { ...BITS.counts, capRemaining: 5 } }
      batches = [running, end]
      const user = userEvent.setup()
      render('/rewards/r1')
      await user.click(await screen.findByRole('tab', { name: 'Grant' }))
      expect(await screen.findByText('Active — Running…')).toBeInTheDocument()
      expect(await screen.findByText(expected, {}, { timeout: 5000 })).toBeInTheDocument()
    },
    10_000
  )

  it('names the tier and the cap left before a tier grant', async () => {
    reward = { ...BITS, status: 'ACTIVE', counts: { ...BITS.counts, capRemaining: 5 } }
    const user = userEvent.setup()
    render('/rewards/r1')
    await user.click(await screen.findByRole('tab', { name: 'Grant' }))
    await user.click(screen.getByRole('combobox', { name: 'Tier to grant' }))
    await user.click(await screen.findByRole('option', { name: 'Active' }))
    await user.click(screen.getByRole('button', { name: 'Grant to tier' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('Everyone now in Active')
    expect(dialog).toHaveTextContent('5 left under the cap')
    await user.click(within(dialog).getByRole('button', { name: 'Grant' }))
    await waitFor(() => expect(writes()[0]?.body).toEqual({ tierCode: 'ACTIVE' }))
  })
})

describe('permissions', () => {
  it.each([
    ['rewards.write', ['Duplicate'], ['Switch on']],
    ['rewards.publish', ['Switch on'], ['Duplicate']],
  ])('with only %s offers only its actions', async (key, shown, hidden) => {
    permissions = ['rewards.read', key]
    render('/rewards/r1')
    for (const name of shown) {
      expect(await screen.findByRole('button', { name })).toBeInTheDocument()
    }
    for (const name of hidden) {
      expect(button(name)).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('tab', { name: 'Grant' })).not.toBeInTheDocument()
  })

  it('offers no grant or revoke without rewards.grant', async () => {
    permissions = ['rewards.read']
    render('/member')
    await screen.findAllByText('Welcome up')
    expect(button('Grant a reward')).not.toBeInTheDocument()
    expect(button('Revoke')).not.toBeInTheDocument()
  })

  it('offers grant and revoke on the user page with it', async () => {
    permissions = ['rewards.read', 'rewards.grant']
    render('/member')
    expect(await screen.findByRole('button', { name: 'Grant a reward' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Revoke' })).toBeInTheDocument()
  })
})

describe('a reward product thumbnail', () => {
  it('uses the served thumbUrl, and a placeholder when there is none', () => {
    const product = { productName: 'Tee', skuCode: 'TEE', variantLabel: 'M' }
    const { container, rerender } = rtlRender(
      <RewardProductLine product={{ ...product, thumbUrl: 'https://cdn.test/tee.jpg' }} />
    )
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/tee.jpg')
    rerender(<RewardProductLine product={product} />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByLabelText('No image')).toBeTruthy()
  })
})
