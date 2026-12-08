import * as React from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { LabelledInput } from '@/components/form/LabelledInput'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FilterSelect } from '@/components/common/FilterSelect'
import { NoticeBanner, noticeFromError, type Notice } from '@/components/common/NoticeBanner'
import { useRewardTiers } from '@/components/rewards/reward-lookups'
import { usePermissions } from '@/auth/usePermissions'
import { useUsersQuery, type UserSummary } from '@/api/users'
import {
  useGrantBatchesQuery,
  useGrantToMemberMutation,
  useGrantToTierMutation,
  useInvalidateRewards,
  type GrantBatch,
  type Reward,
} from '@/api/rewards'
import { useDebounced } from '@/lib/use-debounced'
import { formatDateTime } from '@/lib/dates'

function GrantTab({ reward }: { reward: Reward }) {
  const on = reward.status === 'ACTIVE'
  return (
    <div className="flex flex-col gap-4">
      {on ? (
        <>
          <ToMember rewardId={reward.id!} />
          <ToTier reward={reward} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {reward.status === 'DRAFT'
            ? 'Switch this reward on to grant it.'
            : 'This reward has ended; it can no longer be granted.'}
        </p>
      )}
      <Batches rewardId={reward.id!} />
    </div>
  )
}

function Refusal({ notice, onClose }: { notice?: Notice; onClose: () => void }) {
  return notice ? <NoticeBanner notice={notice} onReload={onClose} onDismiss={onClose} /> : null
}

function ToMember({ rewardId }: { rewardId: string }) {
  const { has } = usePermissions()
  const grant = useGrantToMemberMutation()
  const [search, setSearch] = React.useState('')
  const [member, setMember] = React.useState<UserSummary | undefined>()
  const [note, setNote] = React.useState('')
  const [notice, setNotice] = React.useState<Notice | undefined>()
  const term = useDebounced(search.trim(), 300)

  function run() {
    setNotice(undefined)
    grant
      .mutateAsync({ rewardId, userId: member!.id!, note })
      .then(() => {
        toast.success(`Granted to ${member!.name ?? member!.mobile}`)
        setMember(undefined)
        setSearch('')
        setNote('')
      })
      .catch((error) => setNotice(noticeFromError(error, 'This reward')))
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>To a member</CardTitle>
      </CardHeader>
      <CardContent className="flex max-w-xl flex-col gap-3">
        <Refusal notice={notice} onClose={() => setNotice(undefined)} />
        {!has('identity.user.read') ? (
          <p className="text-sm text-muted-foreground">
            Finding a member needs the <code>identity.user.read</code> permission.
          </p>
        ) : member ? (
          <div className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
            <span className="flex-1">
              {member.name} <span className="font-mono">{member.mobile}</span>
            </span>
            <Button size="sm" variant="ghost" onClick={() => setMember(undefined)}>
              Change
            </Button>
          </div>
        ) : (
          <>
            <Input
              aria-label="Find a member by name or mobile"
              placeholder="Find a member by name or mobile…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {term.length >= 2 && <MemberResults search={term} onPick={setMember} />}
          </>
        )}
        <LabelledInput
          id="grant-note"
          label="Note (optional)"
          value={note}
          onValueChange={setNote}
        />
        <div>
          <Button disabled={!member || grant.isPending} onClick={run}>
            Grant
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function MemberResults({ search, onPick }: { search: string; onPick: (m: UserSummary) => void }) {
  const users = useUsersQuery({ page: 0, size: 8, search })
  const rows = users.data?.content ?? []
  if (users.isLoading) {
    return <p className="text-sm text-muted-foreground">Searching…</p>
  }
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">No member matches “{search}”.</p>
  }
  return (
    <ul className="flex flex-col divide-y rounded-md border">
      {rows.map((m) => (
        <li key={m.id}>
          <button
            type="button"
            className="flex w-full gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
            onClick={() => onPick(m)}
          >
            <span className="flex-1 truncate">{m.name}</span>
            <span className="font-mono">{m.mobile}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function ToTier({ reward }: { reward: Reward }) {
  const { tiers, tierName, canRead } = useRewardTiers()
  const grant = useGrantToTierMutation(reward.id!)
  const [tierCode, setTierCode] = React.useState('')
  const [note, setNote] = React.useState('')
  const [confirming, setConfirming] = React.useState(false)
  const [notice, setNotice] = React.useState<Notice | undefined>()
  const left = reward.counts?.capRemaining

  function run() {
    setNotice(undefined)
    grant
      .mutateAsync({ tierCode, note })
      .then(() => {
        setTierCode('')
        setNote('')
      })
      .catch((error) => setNotice(noticeFromError(error, 'This reward')))
      .finally(() => setConfirming(false))
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>To everyone in a tier</CardTitle>
      </CardHeader>
      <CardContent className="flex max-w-xl flex-col gap-3">
        <Refusal notice={notice} onClose={() => setNotice(undefined)} />
        {!canRead && (
          <p className="text-sm text-muted-foreground">
            Choosing a tier needs the <code>membership.read</code> permission.
          </p>
        )}
        <FilterSelect
          ariaLabel="Tier to grant"
          allLabel="Choose a tier"
          value={tierCode}
          onChange={setTierCode}
          options={tiers.map((t) => ({ value: t.code!, label: t.name! }))}
        />
        <LabelledInput
          id="tier-grant-note"
          label="Note (optional)"
          value={note}
          onValueChange={setNote}
        />
        <div>
          <Button disabled={!tierCode} onClick={() => setConfirming(true)}>
            Grant to tier
          </Button>
        </div>
      </CardContent>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Grant to a tier"
        confirmLabel="Grant"
        pending={grant.isPending}
        onConfirm={run}
      >
        <p>
          Everyone now in <strong>{tierName(tierCode)}</strong> will be given “{reward.name}”.
        </p>
        <p>
          {left === undefined || left === null
            ? 'This reward has no cap.'
            : `${left} left under the cap; the grant stops when they run out.`}
        </p>
      </ConfirmDialog>
    </Card>
  )
}

const BATCH_STATUS = { RUNNING: 'Running…', COMPLETED: 'Finished', STOPPED: 'Stopped' } as const

function BatchLine({ batch, tier }: { batch: GrantBatch; tier: string }) {
  return (
    <li className="flex flex-col gap-0.5 px-3 py-2 text-sm">
      <span className="font-medium">
        {tier} — {batch.status && BATCH_STATUS[batch.status]}
      </span>
      <span>
        {batch.granted ?? 0} granted · {batch.skippedInactive ?? 0} skipped (not active) ·{' '}
        {batch.skippedNotInTier ?? 0} skipped (no longer in the tier)
      </span>
      {batch.stopReason && <span className="text-destructive">{batch.stopReason}</span>}
      <span className="text-xs text-muted-foreground">
        Started {formatDateTime(batch.startedAt)}
        {batch.note && ` · ${batch.note}`}
      </span>
    </li>
  )
}

function Batches({ rewardId }: { rewardId: string }) {
  const { tierName } = useRewardTiers()
  const invalidate = useInvalidateRewards()
  const query = useGrantBatchesQuery(rewardId)
  const rows = query.data?.content ?? []
  const running = rows.some((b) => b.status === 'RUNNING')

  // When the last running grant finishes, the counts and holders have moved.
  const wasRunning = React.useRef(false)
  React.useEffect(() => {
    if (wasRunning.current && !running) {
      void invalidate()
    }
    wasRunning.current = running
  }, [running, invalidate])

  if (rows.length === 0) {
    return null
  }
  return (
    <section className="flex max-w-xl flex-col gap-2" aria-label="Grants to a tier">
      <h3 className="text-sm font-medium">Grants to a tier</h3>
      <ul className="flex flex-col divide-y rounded-md border" aria-live="polite">
        {rows.map((batch) => (
          <BatchLine key={batch.id} batch={batch} tier={tierName(batch.tierCode!)} />
        ))}
      </ul>
    </section>
  )
}

export { GrantTab }
