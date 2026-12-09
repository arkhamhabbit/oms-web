import * as React from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangleIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { AuditList } from '@/components/audit/AuditList'
import { endUsedByWarning, usedByText } from '@/lib/steps'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { BackLink, DetailError } from '@/components/common/PageParts'
import { NoticeBanner, noticeFromError, type Notice } from '@/components/common/NoticeBanner'
import { GrantTab } from '@/components/rewards/GrantTab'
import { HoldersTab } from '@/components/rewards/HoldersTab'
import {
  RewardProductLine,
  RewardSentence,
  RewardStatusBadge,
} from '@/components/rewards/RewardText'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'
import { usePermissions } from '@/auth/usePermissions'
import {
  useDuplicateRewardMutation,
  useRewardActionMutation,
  useRewardQuery,
  type Reward,
} from '@/api/rewards'
import { END_SENTENCE, STOCK_NOTICE } from '@/lib/rewards'

type Tab = 'holders' | 'grant' | 'history'

function Tiles({ reward }: { reward: Reward }) {
  const c = reward.counts ?? {}
  const tiles: [string, number | undefined][] = [
    ['Handed out', c.handedOut],
    ['New', c.newCount],
    ['Claimed', c.claimed],
    ['Used', c.used],
    ['Expired', c.expired],
    ['Revoked', c.revoked],
  ]
  if (c.capRemaining !== undefined && c.capRemaining !== null) {
    tiles.push(['Left', c.capRemaining])
  }
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {tiles.map(([label, value]) => (
        <Card key={label}>
          <CardContent className="p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-xl font-semibold">{(value ?? 0).toLocaleString('en-IN')}</dd>
          </CardContent>
        </Card>
      ))}
    </dl>
  )
}

function RewardDetailPage() {
  const { id = '' } = useParams()
  const query = useRewardQuery(id)
  const reward = query.data
  useBreadcrumb([{ label: 'Rewards', to: '/rewards' }, { label: reward?.name ?? 'Reward' }])

  if (query.isError) {
    return (
      <DetailError
        error={query.error}
        noun="reward"
        back={{ to: '/rewards', label: 'Rewards' }}
        permission="rewards.read"
      />
    )
  }
  if (!reward) {
    return <p className="text-sm text-muted-foreground">Loading…</p>
  }
  // Keyed so a duplicate, opened from here, starts with a clean page.
  return <Detail key={reward.id} reward={reward} onReload={() => void query.refetch()} />
}

function Detail({ reward, onReload }: { reward: Reward; onReload: () => void }) {
  const navigate = useNavigate()
  const { has } = usePermissions()
  const action = useRewardActionMutation(reward.id!)
  const duplicate = useDuplicateRewardMutation()
  const [tab, setTab] = React.useState<Tab>('holders')
  const [confirm, setConfirm] = React.useState<'activate' | 'end' | undefined>()
  const [notice, setNotice] = React.useState<Notice | undefined>()

  function fail(error: unknown) {
    setNotice(noticeFromError(error, 'This reward'))
  }

  function run() {
    if (!confirm) {
      return
    }
    const kind = confirm
    setNotice(undefined)
    action
      .mutateAsync({ action: kind, version: reward.version! })
      .then(() => toast.success(kind === 'activate' ? 'Reward switched on' : 'Reward ended'))
      .catch(fail)
      .finally(() => setConfirm(undefined))
  }

  function copy() {
    duplicate
      .mutateAsync(reward.id!)
      .then((draft) => {
        toast.success('Duplicated as a new draft')
        navigate(`/rewards/${draft.id}`)
      })
      .catch(fail)
  }

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: 'holders', label: 'Holders', show: true },
    { key: 'grant', label: 'Grant', show: has('rewards.grant') },
    { key: 'history', label: 'History', show: has('rewards.read') },
  ]

  return (
    <div className="flex flex-col gap-4">
      <BackLink to="/rewards" label="Rewards" />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{reward.name}</h1>
        <RewardStatusBadge status={reward.status} />
        {reward.label && <span className="rounded-full border px-2 text-xs">{reward.label}</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          {has('rewards.write') && (
            <>
              <Button variant="outline" asChild>
                <Link to={`/rewards/${reward.id}/edit`}>Edit</Link>
              </Button>
              <Button variant="outline" disabled={duplicate.isPending} onClick={copy}>
                Duplicate
              </Button>
            </>
          )}
          {has('rewards.publish') && reward.status === 'DRAFT' && (
            <Button onClick={() => setConfirm('activate')}>Switch on</Button>
          )}
          {has('rewards.publish') && reward.status === 'ACTIVE' && (
            <Button variant="destructive" onClick={() => setConfirm('end')}>
              End
            </Button>
          )}
        </div>
      </div>
      <p className="text-sm">
        <RewardSentence reward={reward} />
      </p>
      {(reward.milestoneDayCounts?.length ?? 0) > 0 && (
        <p className="-mt-2 text-sm font-medium">{usedByText(reward.milestoneDayCounts)}</p>
      )}
      {reward.description && (
        <p className="-mt-2 text-sm text-muted-foreground">{reward.description}</p>
      )}
      {reward.kind === 'PRODUCT' && (
        <>
          <RewardProductLine product={reward.product} />
          {reward.status !== 'ENDED' && (
            <p className="text-sm text-muted-foreground">{STOCK_NOTICE}</p>
          )}
        </>
      )}
      {(reward.notes?.length ?? 0) > 0 && (
        <div className="flex gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          <ul>
            {reward.notes!.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}
      {notice && (
        <NoticeBanner notice={notice} onReload={onReload} onDismiss={() => setNotice(undefined)} />
      )}
      <Tiles reward={reward} />

      <div role="tablist" className="flex gap-1 border-b pb-1">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <Button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              size="sm"
              variant={tab === t.key ? 'default' : 'ghost'}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </Button>
          ))}
      </div>
      {tab === 'holders' && <HoldersTab rewardId={reward.id!} />}
      {tab === 'grant' && has('rewards.grant') && <GrantTab reward={reward} />}
      {tab === 'history' && has('rewards.read') && (
        <AuditList
          filters={{}}
          rewardHistoryOf={reward.id}
          emptyMessage="No changes recorded for this reward."
        />
      )}

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(open) => !open && setConfirm(undefined)}
        title={confirm === 'end' ? 'End reward' : 'Switch on reward'}
        confirmLabel={confirm === 'end' ? 'End reward' : 'Switch on'}
        destructive={confirm === 'end'}
        pending={action.isPending}
        onConfirm={run}
      >
        <p>
          <RewardSentence reward={reward} />
        </p>
        <p>{confirm === 'end' ? END_SENTENCE : 'Its terms cannot be changed after this.'}</p>
        {confirm === 'end' && (reward.milestoneDayCounts?.length ?? 0) > 0 && (
          <p className="font-medium">{endUsedByWarning(reward.milestoneDayCounts)}</p>
        )}
      </ConfirmDialog>
    </div>
  )
}

export default RewardDetailPage
