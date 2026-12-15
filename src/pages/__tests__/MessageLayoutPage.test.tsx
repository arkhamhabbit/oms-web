import { calls, json, refusal, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import { BreadcrumbProvider } from '@/layouts/breadcrumb-context'
import MessageLayoutPage from '@/pages/MessageLayoutPage'

installRadixPolyfills()

const LAYOUT = {
  fontFamily: 'Arial, Helvetica, sans-serif',
  textColor: '#222222',
  ruleColor: '#dddddd',
  headerBackground: '#f5f5f5',
  updatedAt: '2026-12-14T10:00:00Z',
  version: 4,
}
let permissions: string[]
let write: () => Response

beforeEach(() => {
  resetFetch()
  permissions = ['messages.read', 'messages.manage']
  write = () => json(200, { ...LAYOUT, version: 5 })
  respondWith((call) => {
    if (call.url.pathname === '/api/admin/profile') {
      return json(200, { id: 'a', email: 'a@b.c', name: 'A', permissions, roles: [], version: 1 })
    }
    return call.method === 'GET' ? json(200, LAYOUT) : write()
  })
})

async function open() {
  const router = createMemoryRouter(
    [{ path: '/messages/layout', element: <MessageLayoutPage /> }],
    {
      initialEntries: ['/messages/layout'],
    }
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
  await screen.findByLabelText('Font')
  return userEvent.setup()
}

describe('header, footer and layout', () => {
  it('says the settings apply to every email and links the two parts', async () => {
    await open()
    expect(
      screen.getByText('These apply to every email. Preview any email to see them in place.')
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Edit the header' }).getAttribute('href')).toBe(
      '/messages/email/EMAIL_HEADER'
    )
    expect(screen.getByRole('link', { name: 'Edit the footer' }).getAttribute('href')).toBe(
      '/messages/email/EMAIL_FOOTER'
    )
  })

  it('shows the four values with their rules and saves a changed colour with the version', async () => {
    const user = await open()
    expect((screen.getByLabelText('Text colour') as HTMLInputElement).value).toBe('#222222')
    expect(screen.getAllByText(/A colour like #1a2b3c/)).toHaveLength(3)
    expect(
      screen.getByText(/letters, digits, spaces, commas, hyphens and single quotes/)
    ).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Rule colour'), { target: { value: '#abcdef' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1))
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({
      fontFamily: 'Arial, Helvetica, sans-serif',
      textColor: '#222222',
      ruleColor: '#abcdef',
      headerBackground: '#f5f5f5',
      version: 4,
    })
  })

  it('takes a colour from the picker', async () => {
    const user = await open()
    fireEvent.change(screen.getByLabelText('Header background picker'), {
      target: { value: '#112233' },
    })
    expect((screen.getByLabelText('Header background') as HTMLInputElement).value).toBe('#112233')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true))
  })

  it("shows the server's sentence beside the field", async () => {
    const user = await open()
    write = () =>
      refusal(400, 'VALIDATION_FAILED', 'Some fields are wrong.', [
        { field: 'textColor', message: 'The text colour must be #rrggbb.' },
      ] as never)
    fireEvent.change(screen.getByLabelText('Text colour'), { target: { value: 'red' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const sentence = await screen.findByText('The text colour must be #rrggbb.')
    expect(sentence.parentElement?.id).toBe('layout-textColor-error')
  })

  it('offers Reload when someone else changed it', async () => {
    const user = await open()
    write = () =>
      refusal(409, 'VERSION_CONFLICT', 'stale', [{ field: 'version', message: 's' }] as never)
    fireEvent.change(screen.getByLabelText('Font'), { target: { value: 'Georgia' } })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByRole('button', { name: 'Reload' })
  })

  it('messages.read alone cannot change it', async () => {
    permissions = ['messages.read']
    await open()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect((screen.getByLabelText('Font') as HTMLInputElement).disabled).toBe(true)
  })
})
