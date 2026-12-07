import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { InviteLinkPanel } from '@/components/invites/InviteLinkPanel'
import { IssueInviteDialog } from '@/components/invites/IssueInviteDialog'
import { LinkDialog } from '@/components/team/LinkDialog'

const link = `https://habbit.health/join?ref=${'a1B2c3D4'.repeat(16)}`
const teamLink = `https://admin-test.habbit.health/accept-invite?token=${'Zx9_'.repeat(30)}`
const shareMessage = `You're invited to Habbit.\n\nJoin here:\n${link}\n\n${'See you inside. '.repeat(20)}`
const invite = { mobile: '+919876543210', link, shareMessage }

vi.mock('@/api/invites', () => ({
  useIssueInviteMutation: () => ({ mutateAsync: () => Promise.resolve(invite), isPending: false }),
  useInviteFromWaitlistMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

/** The element whose whole text is exactly `value`, line breaks included. */
const holding = (value: string) =>
  screen.getByText((_, element) => element?.textContent === value, { selector: 'div' })

function expectShownWhole(element: HTMLElement) {
  expect(element).toHaveClass('wrap-anywhere', 'whitespace-pre-wrap', 'min-w-0')
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    expect(node.className).not.toMatch(
      /truncate|line-clamp|whitespace-nowrap|overflow-x|text-ellipsis/
    )
  }
}

afterEach(() => vi.restoreAllMocks())

describe('an issued invite', () => {
  it('shows a very long link and a multi-line message in full', () => {
    render(<InviteLinkPanel invite={invite} />)
    expectShownWhole(holding(link))
    expectShownWhole(holding(shareMessage))
  })

  it('copies the exact link and the exact message', async () => {
    const user = userEvent.setup()
    render(<InviteLinkPanel invite={invite} />)

    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await navigator.clipboard.readText()).toBe(link)
    await user.click(screen.getByRole('button', { name: 'Copy message' }))
    expect(await navigator.clipboard.readText()).toBe(shareMessage)
  })

  it('says so when the browser refuses to copy, leaving the text selectable', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('NotAllowedError'))
    const error = vi.spyOn(toast, 'error')
    const success = vi.spyOn(toast, 'success')
    render(<InviteLinkPanel invite={invite} />)

    await user.click(screen.getByRole('button', { name: 'Copy message' }))

    await waitFor(() =>
      expect(error).toHaveBeenCalledWith('Could not copy the message — select it and copy by hand.')
    )
    expect(success).not.toHaveBeenCalled()
    expect(holding(shareMessage)).toHaveClass('select-all')
  })

  it('moves focus to Copy link when the form turns into the issued view', async () => {
    const user = userEvent.setup()
    render(<IssueInviteDialog open onOpenChange={vi.fn()} />)

    await user.type(screen.getByLabelText('Mobile'), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Issue invite' }))

    expect(await screen.findByRole('button', { name: 'Copy link' })).toHaveFocus()
  })
})

describe('a team link', () => {
  it('is shown whole and copied exactly', async () => {
    const user = userEvent.setup()
    render(
      <LinkDialog open onOpenChange={vi.fn()} title="Invite link" description="" link={teamLink} />
    )
    const shown = screen.getByRole('group', { name: 'Link' })
    expect(shown.textContent).toBe(teamLink)
    expectShownWhole(shown)
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await navigator.clipboard.readText()).toBe(teamLink)
  })

  it('says so when there is no clipboard at all', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue(undefined as unknown as Clipboard)
    const error = vi.spyOn(toast, 'error')
    render(
      <LinkDialog open onOpenChange={vi.fn()} title="Invite link" description="" link={teamLink} />
    )

    await user.click(screen.getByRole('button', { name: 'Copy link' }))

    await waitFor(() =>
      expect(error).toHaveBeenCalledWith('Could not copy the link — select it and copy by hand.')
    )
  })
})
