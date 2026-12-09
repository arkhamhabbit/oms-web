import * as React from 'react'

import { useSimulatedReadingMutation, type SimulatedReadingResult } from '@/api/steps'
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
import { TEST_FEED_NOTE, earnStateText, indiaToday, readingOutcomeText } from '@/lib/steps'

/** Enters a step reading for a member on a test server. Shown only while the provider is simulated. */
export function TestFeedDialog({ userId, onClose }: { userId: string; onClose: () => void }) {
  const feed = useSimulatedReadingMutation()
  const today = indiaToday()
  const [date, setDate] = React.useState(today)
  const [stepsText, setStepsText] = React.useState('')
  const [source, setSource] = React.useState('')
  const [notice, setNotice] = React.useState<Notice | undefined>()
  const [result, setResult] = React.useState<SimulatedReadingResult | undefined>()
  const steps = /^\d+$/.test(stepsText.trim()) ? Number.parseInt(stepsText.trim(), 10) : null
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (steps === null || !dateOk) {
      return
    }
    setNotice(undefined)
    setResult(undefined)
    feed
      .mutateAsync({ userId, date, steps, sourceId: source.trim() || undefined })
      .then(setResult)
      .catch((error) => setNotice(noticeFromError(error, 'This day')))
  }

  const day = result?.day
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enter test steps</DialogTitle>
          <DialogDescription>{TEST_FEED_NOTE}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="grid gap-1.5">
            <Label htmlFor="feed-date">Date (today or earlier)</Label>
            <Input
              id="feed-date"
              type="date"
              max={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="feed-steps">Steps</Label>
            <Input
              id="feed-steps"
              inputMode="numeric"
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              The day's total from this source, not an addition to it.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="feed-source">Source name (optional)</Label>
            <Input id="feed-source" value={source} onChange={(e) => setSource(e.target.value)} />
          </div>
          {notice && (
            <NoticeBanner
              notice={notice}
              onReload={() => window.location.reload()}
              onDismiss={() => setNotice(undefined)}
            />
          )}
          {result && (
            <div role="status" className="rounded-md border p-3 text-sm">
              <p className="font-medium">{readingOutcomeText(result.outcome)}</p>
              {day && (
                <p>
                  {formatDate(day.date)}: {(day.steps ?? 0).toLocaleString('en-IN')} of{' '}
                  {(day.goalSteps ?? 0).toLocaleString('en-IN')} steps —{' '}
                  {day.goalDay ? 'goal day' : 'not a goal day yet'}. {earnStateText(day)}.
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={steps === null || !dateOk || feed.isPending}>
              Enter steps
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
