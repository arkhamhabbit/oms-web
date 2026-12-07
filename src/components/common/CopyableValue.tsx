import * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * A value the admin has to hand on: shown whole, wrapped inside its box and never truncated. One
 * click selects all of it, for copying by hand when the browser refuses the clipboard.
 */
function CopyableValue({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'min-w-0 rounded bg-muted px-2 py-1 text-xs wrap-anywhere whitespace-pre-wrap select-all',
        className
      )}
      {...props}
    />
  )
}

export { CopyableValue }
