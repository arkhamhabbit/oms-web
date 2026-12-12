import * as React from 'react'
import { toast } from 'sonner'

import { useDisconnectStepsMutation } from '@/api/steps'
import { NoticeBanner, noticeFromError, type Notice } from '@/components/common/NoticeBanner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DISCONNECT_CONFIRM } from '@/lib/steps'

/** The team cuts off a member's phone: says what will happen and needs a reason. */
export function DisconnectDialog({ userId, onClose }: { userId: string; onClose: () => void }) {
  const disconnect = useDisconnectStepsMutation(userId)
  const [reason, setReason] = React.useState('')
  const [notice, setNotice] = React.useState<Notice | undefined>()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!reason.trim()) {
      return
    }
    setNotice(undefined)
    disconnect
      .mutateAsync(reason.trim())
      .then(() => {
        toast.success('Phone disconnected')
        onClose()
      })
      .catch((error) => setNotice(noticeFromError(error, 'This connection')))
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Disconnect this member's phone</DialogTitle>
          <DialogDescription>{DISCONNECT_CONFIRM}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="grid gap-1.5">
            <Label htmlFor="disconnect-reason">Reason (required)</Label>
            <Input
              id="disconnect-reason"
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Kept with the connection history and in the audit log.
            </p>
          </div>
          {notice && (
            <NoticeBanner
              notice={notice}
              onReload={() => window.location.reload()}
              onDismiss={() => setNotice(undefined)}
            />
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!reason.trim() || disconnect.isPending}
            >
              Disconnect
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
