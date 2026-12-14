import * as React from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

import { useRewardsQuery } from '@/api/rewards'
import {
  useMilestoneAwardsQuery,
  useMilestonesQuery,
  useRemoveMilestoneMutation,
  useSaveMilestoneMutation,
  type AwardStatus,
  type Milestone,
  type MilestoneAward,
} from '@/api/steps'
import { usePermissions } from '@/auth/usePermissions'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FilterSelect } from '@/components/common/FilterSelect'
import { NoticeBanner, noticeFromError, type Notice } from '@/components/common/NoticeBanner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { isApiError } from '@/lib/api-error'
import { formatDateTime } from '@/lib/dates'
import {
  AWARD_STATUS_TEXT,
  MILESTONE_ENDED_REWARD,
  MILESTONE_NAME_HELP,
  MILESTONE_ONCE,
  MILESTONE_REMOVE_WARNING,
  MILESTONE_REWARD_HELP,
  dayCountChangeWarning,
  daysText,
  FORMER_MEMBER,
  staffName,
} from '@/lib/steps'

export function MilestonesTab() {
  const { has } = usePermissions()
  const canWrite = has('steps.write')
  const list = useMilestonesQuery()
  const remove = useRemoveMilestoneMutation()
  const [editing, setEditing] = React.useState<Milestone | 'new' | undefined>()
  const [removing, setRemoving] = React.useState<Milestone | undefined>()
  const [awardsOf, setAwardsOf] = React.useState<Milestone | undefined>()
  const [notice, setNotice] = React.useState<Notice | undefined>()

  function doRemove() {
    if (!removing) {
      return
    }
    setNotice(undefined)
    remove
      .mutateAsync(removing)
      .then(() => toast.success(`The ${removing.dayCount}-day milestone was removed`))
      .catch((error) => setNotice(noticeFromError(error, 'This milestone')))
      .finally(() => setRemoving(undefined))
  }

  // The list holds removed milestones too; only live ones can be edited or removed.
  const all = [...(list.data ?? [])].sort((a, b) => (a.dayCount ?? 0) - (b.dayCount ?? 0))
  const rows = all.filter((m) => !m.removedAt)
  const removed = all.filter((m) => m.removedAt)

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <div className="flex items-start gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          A milestone hands out a reward the first time a member's streak reaches its day count.{' '}
          {MILESTONE_ONCE}
        </p>
        {canWrite && (
          <Button className="ml-auto" onClick={() => setEditing('new')}>
            Add milestone
          </Button>
        )}
      </div>
      {notice && (
        <NoticeBanner
          notice={notice}
          onReload={() => void list.refetch()}
          onDismiss={() => setNotice(undefined)}
        />
      )}
      {list.isError && (
        <p role="alert" className="text-sm text-destructive">
          {isApiError(list.error) ? list.error.message : 'The milestones could not be loaded.'}
        </p>
      )}
      <Card>
        <CardContent className="pt-6">
          {list.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No milestones yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-1 pr-3">Streak</th>
                    <th className="pr-3">Name</th>
                    <th className="pr-3">Reward</th>
                    <th className="pr-3">Paid</th>
                    <th className="pr-3">Missed</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m.id} className="border-t align-top">
                      <td className="py-2 pr-3 font-medium">{daysText(m.dayCount)}</td>
                      <td className="py-2 pr-3">{m.name || '—'}</td>
                      <td className="pr-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={`/rewards/${m.rewardId}`} className="underline">
                            {m.rewardName}
                          </Link>
                          <Badge
                            variant={m.rewardStatus === 'ACTIVE' ? 'secondary' : 'destructive'}
                          >
                            {m.rewardStatus === 'ACTIVE'
                              ? 'Active'
                              : m.rewardStatus === 'ENDED'
                                ? 'Ended'
                                : 'Draft'}
                          </Badge>
                        </div>
                        {m.createdByName !== undefined && m.createdBy && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Added by {staffName(m.createdByName)}
                          </p>
                        )}
                        {m.rewardStatus !== 'ACTIVE' && (
                          <p className="mt-1 text-xs text-destructive">{MILESTONE_ENDED_REWARD}</p>
                        )}
                      </td>
                      <td className="pr-3">{m.paid ?? 0}</td>
                      <td className="pr-3">{m.missed ?? 0}</td>
                      <td className="text-right whitespace-nowrap">
                        <Button size="sm" variant="ghost" onClick={() => setAwardsOf(m)}>
                          Awards
                        </Button>
                        {canWrite && (
                          <>
                            <Button size="sm" variant="ghost" onClick={() => setEditing(m)}>
                              Edit
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setRemoving(m)}>
                              Remove
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {removed.length > 0 && <RemovedCard milestones={removed} onAwards={setAwardsOf} />}

      {awardsOf && <AwardsCard key={awardsOf.id} milestone={awardsOf} />}

      {editing && (
        <MilestoneDialog
          key={editing === 'new' ? 'new' : editing.id}
          existing={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(undefined)}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(undefined)}
        title={`Remove the ${removing?.dayCount}-day milestone?`}
        confirmLabel="Remove milestone"
        destructive
        pending={remove.isPending}
        onConfirm={doRemove}
      >
        <p>{MILESTONE_REMOVE_WARNING}</p>
      </ConfirmDialog>
    </div>
  )
}

/** Removed milestones: what they were and who removed them. Nothing here can be changed. */
function RemovedCard({
  milestones,
  onAwards,
}: {
  milestones: Milestone[]
  onAwards: (milestone: Milestone) => void
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Removed</CardTitle>
        <CardDescription>These pay nothing more.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul aria-label="Removed milestones" className="text-sm">
          {milestones.map((m) => (
            <li key={m.id} className="flex items-start gap-3 border-t py-2">
              <div className="flex-1">
                <p>
                  <span className="font-medium">{daysText(m.dayCount)}</span>
                  {m.name ? ` · ${m.name}` : ''} ·{' '}
                  <Link to={`/rewards/${m.rewardId}`} className="underline">
                    {m.rewardName}
                  </Link>
                </p>
                <p className="text-xs text-muted-foreground">
                  Removed by {staffName(m.removedByName)} on {formatDateTime(m.removedAt)} · Paid{' '}
                  {m.paid ?? 0}
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => onAwards(m)}>
                Awards
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function MilestoneDialog({
  existing,
  onClose,
}: {
  existing: Milestone | undefined
  onClose: () => void
}) {
  const save = useSaveMilestoneMutation(existing)
  const rewards = useRewardsQuery({
    page: 0,
    size: 100,
    status: 'ACTIVE',
    distribution: 'GRANT_ONLY',
  })
  const [dayText, setDayText] = React.useState(existing?.dayCount ? String(existing.dayCount) : '')
  const [rewardId, setRewardId] = React.useState(existing?.rewardId ?? '')
  const [name, setName] = React.useState(existing?.name ?? '')
  const [notice, setNotice] = React.useState<Notice | undefined>()
  const days = /^\d+$/.test(dayText.trim()) ? Number.parseInt(dayText.trim(), 10) : null
  const options = rewards.data?.content ?? []
  const dayChanged = !!existing && days !== null && days !== existing.dayCount

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (days === null || !rewardId) {
      return
    }
    setNotice(undefined)
    save
      // Blank means no name: left out of a new milestone, sent as null to clear an existing one.
      .mutateAsync({
        dayCount: days,
        rewardId,
        name: name.trim() || (existing ? null : undefined),
      })
      .then(() => {
        toast.success(existing ? 'Milestone saved' : 'Milestone added')
        onClose()
      })
      .catch((error) => setNotice(noticeFromError(error, 'This milestone')))
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {existing ? `Edit the ${existing.dayCount}-day milestone` : 'Add a milestone'}
          </DialogTitle>
          <DialogDescription>{MILESTONE_ONCE}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="grid gap-1.5">
            <Label htmlFor="milestone-days">Streak (days)</Label>
            <Input
              id="milestone-days"
              inputMode="numeric"
              value={dayText}
              onChange={(e) => setDayText(e.target.value)}
              aria-invalid={days === null && dayText !== '' ? true : undefined}
            />
            <p className="text-xs text-muted-foreground">
              The number of days in a row a member must reach the goal.
            </p>
            {dayChanged && <p className="text-sm">{dayCountChangeWarning(days!)}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="milestone-name">Name (optional)</Label>
            <Input
              id="milestone-name"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{MILESTONE_NAME_HELP}</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="milestone-reward">Reward</Label>
            <Select value={rewardId} onValueChange={setRewardId}>
              <SelectTrigger id="milestone-reward" className="w-full">
                <SelectValue placeholder="Choose a reward" />
              </SelectTrigger>
              <SelectContent>
                {options.map((r) => (
                  <SelectItem key={r.id} value={r.id!}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {MILESTONE_REWARD_HELP}{' '}
              <Link to="/rewards/new" className="underline">
                Create a reward
              </Link>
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
            <Button type="submit" disabled={days === null || !rewardId || save.isPending}>
              {existing ? 'Save' : 'Add milestone'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const AWARD_FILTER: { value: AwardStatus; label: string }[] = [
  { value: 'PAID', label: 'Paid' },
  { value: 'MISSED', label: 'Missed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

function AwardsCard({ milestone }: { milestone: Milestone }) {
  const [status, setStatus] = React.useState<AwardStatus | ''>('')
  const [page, setPage] = React.useState(0)
  const awards = useMilestoneAwardsQuery(milestone.id, {
    page,
    size: 20,
    status: status || undefined,
  })
  const rows = awards.data?.content ?? []
  const pages = awards.data?.totalPages ?? 0
  return (
    <Card>
      <CardHeader>
        <CardTitle>Awards — the {milestone.dayCount}-day milestone</CardTitle>
        <CardDescription>Who reached it, and what became of the reward.</CardDescription>
        <div className="pt-2">
          <FilterSelect
            value={status}
            onChange={(v) => {
              setStatus(v)
              setPage(0)
            }}
            options={AWARD_FILTER}
            ariaLabel="Filter awards by status"
            allLabel="All statuses"
          />
        </div>
      </CardHeader>
      <CardContent>
        {awards.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No awards.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1 pr-3">Member</th>
                <th className="pr-3">Reached</th>
                <th className="pr-3">Status</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className="border-t align-top">
                  <td className="py-1 pr-3">
                    <MemberLink award={a} />
                  </td>
                  <td className="pr-3">{formatDateTime(a.reachedAt)}</td>
                  <td className="pr-3">{a.status ? AWARD_STATUS_TEXT[a.status] : ''}</td>
                  <td>
                    {a.status === 'PAID' && `Paid ${formatDateTime(a.paidAt)}`}
                    {a.status === 'MISSED' && (a.missMessage ?? a.missReason)}
                    {a.status === 'CANCELLED' && 'The milestone was removed before it was paid.'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {pages > 1 && (
          <div className="flex items-center gap-2 pt-3 text-sm">
            <Button
              size="sm"
              variant="outline"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span>
              Page {page + 1} of {pages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page + 1 >= pages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/** The award serves the member's name and mobile itself. */
function MemberLink({ award }: { award: MilestoneAward }) {
  const label = award.memberName?.trim() || award.memberMobile || FORMER_MEMBER
  if (!award.memberName && !award.memberMobile) {
    return <span className="text-muted-foreground">{label}</span>
  }
  return (
    <Link to={`/users/${award.userId}`} className="underline">
      {label}
    </Link>
  )
}
