import { json, resetFetch, respondWith } from '@/test/fake-fetch'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import AppShell from '@/layouts/AppShell'

beforeEach(() => {
  resetFetch()
  respondWith(() =>
    json(200, {
      id: 'a',
      email: 'a@b.c',
      name: 'A',
      permissions: ['steps.read', 'notifications.read', 'messages.read'],
      roles: [],
      version: 1,
    })
  )
})

describe('the side menu', () => {
  it.each([
    ['/notifications', 'Notifications'],
    ['/messages', 'Messages'],
    ['/steps', 'Daily step goal'],
  ])('on %s marks only %s as the current page', async (path, label) => {
    const router = createMemoryRouter(
      [{ element: <AppShell />, children: [{ path, element: <p>page</p> }] }],
      { initialEntries: [path] }
    )
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )
    await screen.findByRole('link', { name: label })
    const current = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.textContent)).toEqual([label])
  })
})
