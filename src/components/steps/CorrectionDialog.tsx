import * as React from 'react'
import { toast } from 'sonner'

import { useStepCorrectionMutation, type StepCorrectionResult } from '@/api/steps'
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
import { formatDate } from '@/lib/dates'
import { REMOVE_DAY_CONFIRM, addDayConfirm, reversalText } from '@/lib/steps'

export type CorrectionAction = 'add' | 'remove'

/** Add or remove a goal day: says what will happen, needs a reason, then shows the outcome. */
export function CorrectionDialog({
  userId,
  date,
  action,
  claimHours,
  onClose,
}: {
  userId: string
  date: string
  action: CorrectionAction
  claimHours: number | undefined
  onClose: () => void
}) {
  const correct = useStepCorrectionMutation(userId)
  const [reason, setReason] = React.useState('')
  const [notice, setNotice] = React.useState<Notice | undefined>()
  const [done, setDone] = React.useState<StepCorrectionResult | undefined>()
  const adding = action === 'add'

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!reason.trim()) {
      return
    }
    setNotice(undefined)
    correct
      .mutateAsync({ date, action, reason: reason.trim() })
      .then((result) => {
        toast.success(adding ? 'Goal day added' : 'Goal day removed')
        if (adding) {
          onClose()
        } else {
          setDone(result)
        }
      })
      .catch((error) => setNotice(noticeFromError(error, 'This day')))
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {done
              ? `Goal day removed — ${formatDate(date)}`
              : `${adding ? 'Add as a goal day' : 'Remove this goal day'} — ${formatDate(date)}`}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="text-sm text-muted-foreground">
              {done ? (
                <p>{reversalText(done.correction?.reversalOutcome)}</p>
              ) : (
                <p>{adding ? addDayConfirm(claimHours) : REMOVE_DAY_CONFIRM}</p>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <DialogFooter>
            <Button onClick={onClose}>Close</Button>
          </DialogFooter>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <div className="grid gap-1.5">
              <Label htmlFor="correction-reason">Reason (required)</Label>
              <Input
                id="correction-reason"
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Kept with the correction and in the audit log.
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
                variant={adding ? 'default' : 'destructive'}
                disabled={!reason.trim() || correct.isPending}
              >
                {adding ? 'Add as a goal day' : 'Remove this goal day'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
