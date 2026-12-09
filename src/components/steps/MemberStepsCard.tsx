import * as React from 'react'

import {
  useMemberStepCorrectionsQuery,
  useMemberStepDaysQuery,
  useMemberStepMilestonesQuery,
  useMemberStepReadingsQuery,
  useMemberStepStatusQuery,
  useStepSettingsQuery,
  type StepDay,
} from '@/api/steps'
import { usePermissions } from '@/auth/usePermissions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CorrectionDialog, type CorrectionAction } from '@/components/steps/CorrectionDialog'
import { TestFeedDialog } from '@/components/steps/TestFeedDialog'
import { isApiError } from '@/lib/api-error'
import { formatDate, formatDateTime } from '@/lib/dates'
import { minorToMajorString } from '@/lib/money'
import {
  AWARD_STATUS_TEXT,
  daysText,
  earnStateText,
  indiaToday,
  monthBounds,
  monthLabel,
  readingOutcomeText,
  shiftMonth,
  staffName,
} from '@/lib/steps'

const count = (n: number | undefined) => (n ?? 0).toLocaleString('en-IN')

function earnAmount(day: StepDay): string {
  const parts: string[] = []
  if (day.earnBits) {
    parts.push(`${count(day.earnBits)} Bits`)
  }
  if (day.earnCarrotsMinor) {
    parts.push(`₹${minorToMajorString(day.earnCarrotsMinor)} Carrots`)
  }
  return parts.join(' + ')
}

/** A member's steps: connection and streak, their days, readings, milestones and corrections. */
export function MemberStepsCard({ userId }: { userId: string }) {
  const { has } = usePermissions()
  const canCorrect = has('steps.correct')
  const settings = useStepSettingsQuery()
  const status = useMemberStepStatusQuery(userId)
  const [anchor, setAnchor] = React.useState(indiaToday())
  const { from, to } = monthBounds(anchor)
  const days = useMemberStepDaysQuery(userId, from, to)
  const [readingsDay, setReadingsDay] = React.useState<string | undefined>()
  const readings = useMemberStepReadingsQuery(userId, readingsDay ?? from, readingsDay ?? to)
  const milestones = useMemberStepMilestonesQuery(userId)
  const [corrPage, setCorrPage] = React.useState(0)
  const corrections = useMemberStepCorrectionsQuery(userId, corrPage, 10)
  const [correcting, setCorrecting] = React.useState<
    { date: string; action: CorrectionAction } | undefined
  >()
  const [feeding, setFeeding] = React.useState(false)
  const [otherDate, setOtherDate] = React.useState('')

  const claimHours = settings.data?.inEffect?.claimHours
  const simulated = !!settings.data?.simulated && has('steps.simulate')
  const s = status.data
  const rows = [...(days.data?.content ?? [])].sort((a, b) =>
    (b.date ?? '').localeCompare(a.date ?? '')
  )
  const today = indiaToday()

  return (
    <Card>
      <CardHeader>
        <CardTitle>Steps</CardTitle>
        <CardDescription>
          The member's step days, what they earned, and every correction the team made.
        </CardDescription>
        {simulated && (
          <div className="pt-2">
            <Button variant="outline" size="sm" onClick={() => setFeeding(true)}>
              Enter test steps
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {status.isError && (
          <p role="alert" className="text-sm text-destructive">
            {isApiError(status.error)
              ? status.error.message
              : "The member's steps could not be loaded."}
          </p>
        )}
        {s && (
          <dl className="grid gap-3 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Step source</dt>
              <dd className="font-medium">
                {s.connected ? 'Connected' : 'Not connected'}
                {s.lastDataAt ? (
                  <span className="block text-xs font-normal text-muted-foreground">
                    Last data {formatDateTime(s.lastDataAt)}
                  </span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Current streak</dt>
              <dd className="font-medium">{daysText(s.currentStreak)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Longest streak</dt>
              <dd className="font-medium">{daysText(s.longestStreak)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Last goal day</dt>
              <dd className="font-medium">{s.lastGoalDay ? formatDate(s.lastGoalDay) : '—'}</dd>
            </div>
          </dl>
        )}

        <section aria-label="Days" className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">Days</h3>
            <Button
              size="sm"
              variant="outline"
              aria-label="Previous month"
              onClick={() => setAnchor(shiftMonth(anchor, -1))}
            >
              ‹
            </Button>
            <span className="text-sm">{monthLabel(anchor)}</span>
            <Button
              size="sm"
              variant="outline"
              aria-label="Next month"
              onClick={() => setAnchor(shiftMonth(anchor, 1))}
            >
              ›
            </Button>
          </div>
          {days.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No step days this month.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-1 pr-3">Date</th>
                    <th className="pr-3">Steps</th>
                    <th className="pr-3">Goal</th>
                    <th className="pr-3">Goal day</th>
                    <th className="pr-3">Earn</th>
                    <th className="pr-3">Last correction</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((d) => (
                    <tr key={d.id} className="border-t align-top">
                      <td className="py-1 pr-3">{formatDate(d.date)}</td>
                      <td className="pr-3">{count(d.steps)}</td>
                      <td className="pr-3">{count(d.goalSteps)}</td>
                      <td className="pr-3">
                        {d.goalDay ? 'Yes' : 'No'}
                        {d.goalDay && d.reachedBy === 'TEAM' && (
                          <span className="block text-xs text-muted-foreground">
                            added by the team
                          </span>
                        )}
                        {d.removedAt && (
                          <span className="block text-xs text-muted-foreground">
                            removed by {staffName(d.removedByName)}
                          </span>
                        )}
                      </td>
                      <td className="pr-3">
                        {earnAmount(d) && <span className="block">{earnAmount(d)}</span>}
                        {earnStateText(d)}
                      </td>
                      <td className="pr-3 text-xs">
                        {d.lastCorrection ? (
                          <>
                            {d.lastCorrection.action === 'ADD' ? 'Added' : 'Removed'} by{' '}
                            {staffName(d.lastCorrection.correctedByName)}: {d.lastCorrection.reason}
                          </>
                        ) : (
                          ''
                        )}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <Button size="sm" variant="ghost" onClick={() => setReadingsDay(d.date)}>
                          Readings
                        </Button>
                        {canCorrect && !d.goalDay && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setCorrecting({ date: d.date!, action: 'add' })}
                          >
                            Add as a goal day
                          </Button>
                        )}
                        {canCorrect && d.goalDay && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setCorrecting({ date: d.date!, action: 'remove' })}
                          >
                            Remove this goal day
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {canCorrect && (
            <div className="flex flex-wrap items-end gap-2 pt-1">
              <div className="grid gap-1">
                <Label htmlFor="correct-other-date">Correct a day with no row</Label>
                <Input
                  id="correct-other-date"
                  type="date"
                  max={today}
                  className="w-44"
                  value={otherDate}
                  onChange={(e) => setOtherDate(e.target.value)}
                />
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={!otherDate}
                onClick={() => setCorrecting({ date: otherDate, action: 'add' })}
              >
                Add as a goal day
              </Button>
            </div>
          )}
        </section>

        <section aria-label="Readings" className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">
              Readings — {readingsDay ? formatDate(readingsDay) : monthLabel(anchor)}
            </h3>
            {readingsDay && (
              <Button size="sm" variant="ghost" onClick={() => setReadingsDay(undefined)}>
                Whole month
              </Button>
            )}
          </div>
          {(readings.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No readings.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 pr-3">Day</th>
                  <th className="pr-3">Steps</th>
                  <th className="pr-3">Source</th>
                  <th className="pr-3">Measured</th>
                  <th className="pr-3">Received</th>
                  <th>What became of it</th>
                </tr>
              </thead>
              <tbody>
                {readings.data!.map((r, i) => (
                  <tr key={i} className={`border-t ${r.flagged ? 'bg-amber-50' : ''}`}>
                    <td className="py-1 pr-3">{formatDate(r.date)}</td>
                    <td className="pr-3">{count(r.steps)}</td>
                    <td className="pr-3">
                      {r.sourceId}
                      {r.provider ? ` (${r.provider})` : ''}
                    </td>
                    <td className="pr-3">{formatDateTime(r.measuredAt)}</td>
                    <td className="pr-3">{formatDateTime(r.receivedAt)}</td>
                    <td>
                      {r.flagged ? (
                        <Badge variant="destructive">{readingOutcomeText(r.outcome)}</Badge>
                      ) : (
                        readingOutcomeText(r.outcome)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section aria-label="Milestones" className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Milestones</h3>
          {(milestones.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No milestone reached yet.</p>
          ) : (
            <ul className="text-sm">
              {milestones.data!.map((m) => (
                <li key={m.id} className="border-t py-1">
                  <span className="font-medium">{m.dayCount}-day streak</span> —{' '}
                  {m.status ? AWARD_STATUS_TEXT[m.status] : ''}, reached{' '}
                  {formatDateTime(m.reachedAt)}
                  {m.status === 'MISSED' && m.missMessage ? `. ${m.missMessage}` : ''}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Corrections" className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Corrections</h3>
          {(corrections.data?.content ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No corrections.</p>
          ) : (
            <ul className="text-sm">
              {corrections.data!.content!.map((c) => (
                <li key={c.id} className="border-t py-1">
                  {c.action === 'ADD' ? 'Added' : 'Removed'} {formatDate(c.date)} —{' '}
                  {formatDateTime(c.correctedAt)} by {staffName(c.correctedByName)}: {c.reason}
                </li>
              ))}
            </ul>
          )}
          {(corrections.data?.totalPages ?? 0) > 1 && (
            <div className="flex items-center gap-2 text-sm">
              <Button
                size="sm"
                variant="outline"
                disabled={corrPage === 0}
                onClick={() => setCorrPage(corrPage - 1)}
              >
                Previous
              </Button>
              <span>
                Page {corrPage + 1} of {corrections.data!.totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={corrPage + 1 >= corrections.data!.totalPages!}
                onClick={() => setCorrPage(corrPage + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </section>
      </CardContent>
      {correcting && (
        <CorrectionDialog
          key={`${correcting.date}-${correcting.action}`}
          userId={userId}
          date={correcting.date}
          action={correcting.action}
          claimHours={claimHours}
          onClose={() => setCorrecting(undefined)}
        />
      )}
      {feeding && <TestFeedDialog userId={userId} onClose={() => setFeeding(false)} />}
    </Card>
  )
}
