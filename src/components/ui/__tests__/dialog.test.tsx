import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'

// jsdom does no layout, so the classes that put the button bar on the dialog's edge are pinned.
describe('DialogFooter', () => {
  it("sticks to the dialog's bottom edge by cancelling the content's padding", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Description</DialogDescription>
          <DialogFooter>Buttons</DialogFooter>
        </DialogContent>
      </Dialog>
    )
    const content = screen.getByRole('dialog')
    const footer = screen.getByText('Buttons')

    // The footer's three negative offsets each undo this padding; change them together.
    expect(content).toHaveClass('p-6', 'overflow-y-auto')
    expect(footer).toHaveClass('sticky', '-bottom-6', '-mx-6', '-mb-6', 'border-t', 'bg-background')
    expect(footer).not.toHaveClass('bottom-0')
  })

  it('keeps a focused field above the bar, without its own buttons scrolling the content', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Description</DialogDescription>
          <DialogFooter>Buttons</DialogFooter>
        </DialogContent>
      </Dialog>
    )

    expect(screen.getByRole('dialog')).toHaveClass(
      'has-data-[slot=dialog-footer]:scroll-pb-32',
      'sm:has-data-[slot=dialog-footer]:scroll-pb-20'
    )
    expect(screen.getByText('Buttons')).toHaveClass('*:-scroll-mb-32', 'sm:*:-scroll-mb-20')
  })
})
