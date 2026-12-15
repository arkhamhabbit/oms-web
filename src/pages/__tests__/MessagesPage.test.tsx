import { calls, json, refusal, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import { BreadcrumbProvider } from '@/layouts/breadcrumb-context'
import MessagesPage from '@/pages/MessagesPage'

installRadixPolyfills()

const M = (over: Record<string, unknown>) => ({
  channel: 'PUSH',
  audience: 'MEMBER',
  switchable: true,
  enabled: true,
  edited: false,
  revision: 1,
  version: 1,
  changedAt: null,
  changedBy: null,
  changedByName: null,
  description: '',
  ...over,
})

const LIST = [
  M({ type: 'ORDER_CONFIRMED', name: 'Order confirmed', whenSent: 'When an order is confirmed.' }),
  M({
    type: 'NEW_REWARD',
    name: 'A reward for you',
    whenSent: 'When a member is given a reward.',
    edited: true,
    changedAt: '2026-12-14T10:00:00Z',
    changedByName: 'Asha Rao',
  }),
  M({
    channel: 'EMAIL',
    type: 'ORDER_CONFIRMED',
    name: 'Order confirmed email',
    whenSent: 'When an order is confirmed.',
    enabled: false,
  }),
  M({
    channel: 'EMAIL',
    audience: 'STAFF',
    type: 'TEAM_INVITE',
    name: 'Team invite',
    whenSent: 'When a team member is invited.',
    switchable: false,
  }),
  M({
    channel: 'EMAIL',
    audience: 'EVERY_EMAIL',
    type: 'EMAIL_HEADER',
    name: 'Email header',
    whenSent: 'Top of every email.',
    switchable: false,
  }),
]

let permissions: string[]
let listStatus: () => Response
let write: () => Response

beforeEach(() => {
  resetFetch()
  permissions = ['messages.read', 'messages.manage']
  listStatus = () => json(200, LIST)
  write = () => json(200, {})
  respondWith((call) => {
    if (call.url.pathname === '/api/admin/profile') {
      return json(200, { id: 'a', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    }
    return call.method === 'GET' ? listStatus() : write()
  })
})

async function open() {
  const router = createMemoryRouter([{ path: '/messages', element: <MessagesPage /> }], {
    initialEntries: ['/messages'],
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
  await screen.findByText('Order confirmed')
  return userEvent.setup()
}

describe('the Messages list', () => {
  it('shows push notifications first: name, when, edited or original, who and when', async () => {
    await open()
    const push = screen.getByRole('list', { name: 'Push notifications' })
    expect(within(push).getByText('When an order is confirmed.')).toBeTruthy()
    expect(within(push).getByText('Original')).toBeTruthy()
    expect(within(push).getByText('Edited')).toBeTruthy()
    expect(within(push).getByText(/Asha Rao/)).toBeTruthy()
    expect(within(push).getByText('Not changed since it was set up')).toBeTruthy()
    expect(within(push).getByRole('link', { name: 'Order confirmed' }).getAttribute('href')).toBe(
      '/messages/push/ORDER_CONFIRMED'
    )
  })

  it('groups emails as member, staff, then header and footer', async () => {
    const user = await open()
    await user.click(screen.getByRole('tab', { name: 'Emails' }))
    const titles = screen
      .getAllByText(/^(Member emails|Staff emails|Header and footer)$/)
      .map((e) => e.textContent)
    expect(titles).toEqual(['Member emails', 'Staff emails', 'Header and footer'])
    expect(
      within(screen.getByRole('list', { name: 'Member emails' }))
        .getByRole('switch')
        .getAttribute('aria-checked')
    ).toBe('false')
  })

  it('says "Always on", and why, where a message cannot be switched off', async () => {
    const user = await open()
    await user.click(screen.getByRole('tab', { name: 'Emails' }))
    const staff = screen.getByRole('list', { name: 'Staff emails' })
    expect(within(staff).queryByRole('switch')).toBeNull()
    expect(within(staff).getByText('Always on')).toBeTruthy()
    expect(within(staff).getByText(/signing in or joining depends on it/)).toBeTruthy()
  })

  it('switches a message with its version', async () => {
    const user = await open()
    await user.click(screen.getByRole('tab', { name: 'Emails' }))
    write = () => json(200, {})
    await user.click(screen.getByRole('switch', { name: 'Order confirmed email on or off' }))
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1))
    const put = calls.find((c) => c.method === 'PUT')!
    expect(put.url.pathname).toBe('/api/admin/messages/EMAIL/ORDER_CONFIRMED/switch')
    expect(put.body).toEqual({ enabled: true, version: 1 })
  })

  it('shows the server refusing a switch', async () => {
    const user = await open()
    write = () => refusal(422, 'BUSINESS_RULE_VIOLATION', 'It cannot be switched off.')
    await user.click(screen.getByRole('switch', { name: 'Order confirmed on or off' }))
    await screen.findByText('It cannot be switched off.')
  })

  it('messages.read alone sees the list and cannot switch anything', async () => {
    permissions = ['messages.read']
    await open()
    for (const control of screen.getAllByRole('switch')) {
      expect((control as HTMLButtonElement).disabled).toBe(true)
    }
  })

  it('says so when the list cannot be loaded', async () => {
    listStatus = () => refusal(403, 'ACCESS_DENIED', 'You may not see messages.')
    const router = createMemoryRouter([{ path: '/messages', element: <MessagesPage /> }], {
      initialEntries: ['/messages'],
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
    await screen.findByText('You may not see messages.')
  })
})
