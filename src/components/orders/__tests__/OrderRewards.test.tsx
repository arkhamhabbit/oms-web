import { calls, json, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import type { OrderDetail } from '@/api/orders'
import { ManualRefundDialog } from '@/components/orders/ManualRefundDialog'
import { BreadcrumbProvider } from '@/layouts/breadcrumb-context'
import { discountPaidSentence } from '@/lib/orders'
import OrderDetailPage from '@/pages/OrderDetailPage'
import OrdersPage from '@/pages/OrdersPage'

installRadixPolyfills()

const PLAIN: OrderDetail = {
  id: 'o-1',
  number: 'HBT_10000001',
  status: 'CONFIRMED',
  version: 3,
  itemTotalMinor: 80000,
  shippingMinor: 5000,
  carrotsRedeemedMinor: 0,
  payableMinor: 85000,
  gstMinor: 8464,
  refundState: 'NONE',
  lines: [
    {
      lineNumber: 1,
      productName: 'Tee',
      skuCode: 'TEE-M',
      quantity: 1,
      unitPriceMinor: 80000,
      gstRate: 12,
      lineTotalMinor: 80000,
    },
  ],
  payment: { status: 'CAPTURED', amountMinor: 85000 },
}

// items 799 + free tee at 0 − 50 discount + 49 shipping = 798
const WITH_REWARDS: OrderDetail = {
  ...PLAIN,
  number: 'HBT_10000016',
  itemTotalMinor: 79900,
  discountMinor: 5000,
  discountRewardName: 'Ten percent off',
  discountMemberRewardId: 'mr-1',
  shippingMinor: 4900,
  payableMinor: 79800,
  payment: { status: 'CAPTURED', amountMinor: 79800 },
  invoice: {
    id: 'i-1',
    number: 'INV-1',
    issuedAt: '2026-12-09T08:00:00Z',
    discountMinor: 5000,
    taxableMinor: 66000,
  },
  lines: [
    {
      lineNumber: 1,
      productName: 'Tee',
      skuCode: 'TEE-M',
      quantity: 1,
      unitPriceMinor: 79900,
      gstRate: 12,
      lineTotalMinor: 79900,
      discountShareMinor: 5000,
    },
    {
      lineNumber: 2,
      productName: 'Sample Tee',
      skuCode: 'TEE-S',
      quantity: 1,
      unitPriceMinor: 0,
      unitMrpMinor: 49900,
      gstRate: 12,
      lineTotalMinor: 0,
      rewardLine: true,
      rewardName: 'Free tee',
      memberRewardId: 'mr-2',
    },
  ],
}

function serve(order: OrderDetail, permissions = ['orders.read']) {
  respondWith((call) => {
    const path = call.url.pathname
    if (path === '/api/admin/profile') {
      return json(200, { id: 'u', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    }
    if (path === '/api/admin/orders') {
      return json(200, {
        content: [
          { id: 'o-1', number: 'HBT_10000001', status: 'CONFIRMED', refundState: 'NONE' },
          {
            id: 'o-2',
            number: 'HBT_10000016',
            status: 'CONFIRMED',
            refundState: 'NONE',
            discountMinor: 5000,
          },
        ],
        totalElements: 2,
        totalPages: 1,
      })
    }
    return json(200, order)
  })
}

function render(ui: React.ReactElement, path: string, route: string) {
  return rtlRender(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[path]}>
        <BreadcrumbProvider>
          <Routes>
            <Route path={route} element={ui} />
          </Routes>
        </BreadcrumbProvider>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

beforeEach(() => resetFetch())

describe('an order with rewards', () => {
  it('marks the reward line, shows its MRP and the share of the discount on a bought line', async () => {
    serve(WITH_REWARDS)
    render(<OrderDetailPage />, '/orders/o-1', '/orders/:id')
    expect(await screen.findByText('Reward — Free tee')).toBeInTheDocument()
    const rewardRow = screen.getByText('Sample Tee').closest('tr')!
    expect(within(rewardRow).getByText('Free')).toBeInTheDocument()
    expect(within(rewardRow).getByText('MRP ₹499.00')).toBeInTheDocument()
    const boughtRow = screen.getByText('Tee').closest('tr')!
    expect(within(boughtRow).getByText('− ₹50.00 discount')).toBeInTheDocument()
  })

  it('adds up on the screen: items, the discount row, shipping, paid', async () => {
    serve(WITH_REWARDS)
    render(<OrderDetailPage />, '/orders/o-1', '/orders/:id')
    const totals = await screen.findByLabelText('Order totals')
    const labels = within(totals)
      .getAllByRole('term')
      .map((t) => t.textContent)
    expect(labels.slice(0, 3)).toEqual(['Items', 'Discount — Ten percent off', 'Shipping'])
    expect(within(totals).getByText('− ₹50.00')).toBeInTheDocument()
    // 799.00 − 50.00 + 49.00 = 798.00
    expect(within(totals).getByText('₹799.00')).toBeInTheDocument()
    expect(within(totals).getByText('₹49.00')).toBeInTheDocument()
    expect(within(totals).getByText('₹798.00')).toBeInTheDocument()
    expect(79900 - 5000 + 4900).toBe(79800)
  })

  it('shows the discount and the taxable value after it on the invoice', async () => {
    serve(WITH_REWARDS)
    render(<OrderDetailPage />, '/orders/o-1', '/orders/:id')
    expect(
      await screen.findByText(/discount ₹50.00, taxable value after it ₹660.00/)
    ).toBeInTheDocument()
  })

  it('draws an order with no rewards as before', async () => {
    serve(PLAIN)
    render(<OrderDetailPage />, '/orders/o-1', '/orders/:id')
    const totals = await screen.findByLabelText('Order totals')
    expect(within(totals).queryByText(/Discount/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Reward —/)).not.toBeInTheDocument()
    expect(screen.queryByText(/discount$/)).not.toBeInTheDocument()
  })

  it('marks a discounted order in the list without fetching each order', async () => {
    serve(PLAIN)
    render(<OrdersPage />, '/orders', '/orders')
    await waitFor(() => expect(screen.getByText('HBT_10000016')).toBeInTheDocument())
    expect(screen.getAllByText('Discount')).toHaveLength(1)
    expect(calls.some((c) => /\/api\/admin\/orders\/o-/.test(c.url.pathname))).toBe(false)
  })
})

describe('the refund dialog', () => {
  it('says what the customer paid after the discount', async () => {
    const user = userEvent.setup()
    void user
    expect(discountPaidSentence(WITH_REWARDS)).toBe(
      'The customer paid ₹749.00 for items after a ₹50.00 discount.'
    )
    expect(discountPaidSentence(PLAIN)).toBeUndefined()
    serve(WITH_REWARDS)
    render(
      <ManualRefundDialog order={WITH_REWARDS} onClose={() => {}} onStale={() => {}} />,
      '/',
      '/'
    )
    expect(
      await screen.findByText('The customer paid ₹749.00 for items after a ₹50.00 discount.')
    ).toBeInTheDocument()
  })

  it('says nothing about a discount when there was none', async () => {
    serve(PLAIN)
    render(<ManualRefundDialog order={PLAIN} onClose={() => {}} onStale={() => {}} />, '/', '/')
    await screen.findByTestId('refund-left')
    expect(screen.queryByText(/after a/)).not.toBeInTheDocument()
  })
})
