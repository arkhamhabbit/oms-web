import { CopyIcon } from 'lucide-react'
import { toast } from 'sonner'

import { CopyableValue } from '@/components/common/CopyableValue'
import { Button } from '@/components/ui/button'
import type { Invite } from '@/api/invites'
import { copyText } from '@/lib/clipboard'
import { formatDateTime } from '@/lib/dates'

function copy(text: string, what: string) {
  void copyText(text, what).then((copied) => copied && toast.success(`${what} copied`))
}

/** OMS sends nothing: the admin shares the join link and pre-filled message themselves. */
function InviteLinkPanel({
  invite,
  focusCopy,
}: {
  invite: Invite
  /** Set when the panel replaces a form, whose focused button has just gone. */
  focusCopy?: boolean
}) {
  return (
    <div className="flex flex-col gap-3 rounded-md border p-3 text-sm">
      <div className="flex flex-col gap-1">
        <span className="font-medium">Join link</span>
        <CopyableValue className="font-mono">{invite.link}</CopyableValue>
        <div>
          <Button
            size="sm"
            variant="outline"
            autoFocus={focusCopy}
            onClick={() => copy(invite.link ?? '', 'Link')}
          >
            <CopyIcon /> Copy link
          </Button>
        </div>
      </div>
      {invite.shareMessage && (
        <div className="flex flex-col gap-1">
          <span className="font-medium">Message to send</span>
          <CopyableValue>{invite.shareMessage}</CopyableValue>
          <div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => copy(invite.shareMessage ?? '', 'Message')}
            >
              <CopyIcon /> Copy message
            </Button>
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Nothing has been sent — share this yourself. Valid until{' '}
        {formatDateTime(invite.expiresAt) || '—'}.
      </p>
    </div>
  )
}

export { InviteLinkPanel }
