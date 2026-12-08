import * as React from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FilterSelect } from '@/components/common/FilterSelect'
import { ListError } from '@/components/common/PageParts'
import { LabelledInput } from '@/components/form/LabelledInput'
import { noticeFromError } from '@/components/common/NoticeBanner'
import { MemberRewardsTable } from '@/components/rewards/MemberRewardsTable'
import { RewardSentence } from '@/components/rewards/RewardText'
import { usePermissions } from '@/auth/usePermissions'
import { useGrantToMemberMutation, useMemberRewardsQuery, useRewardsQuery } from '@/api/rewards'

const PAGE_SIZE = 10

/** The user page's Rewards: what this member holds, with revoke and grant. */
function MemberRewardsCard({ userId, name }: { userId: string; name: string }) {
  const { has } = usePermissions()
  const [pageIndex, setPageIndex] = React.useState(0)
  const [granting, setGranting] = React.useState(false)
  const query = useMemberRewardsQuery(userId, pageIndex, PAGE_SIZE)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Rewards</CardTitle>
        <CardDescription>Rewards this member has been given or has claimed.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {has('rewards.grant') && (
          <div>
            <Button variant="outline" onClick={() => setGranting(true)}>
              Grant a reward
            </Button>
          </div>
        )}
        {query.isError && <ListError error={query.error} what="Rewards" />}
        <MemberRewardsTable
          by="reward"
          rows={query.data?.content ?? []}
          isLoading={query.isLoading}
          emptyMessage="This member has no rewards."
          serverPagination={{
            pageIndex,
            pageSize: PAGE_SIZE,
            pageCount: query.data?.totalPages ?? 0,
            totalElements: query.data?.totalElements ?? 0,
            onPageIndexChange: setPageIndex,
          }}
        />
      </CardContent>
      {granting && <GrantDialog userId={userId} name={name} onClose={() => setGranting(false)} />}
    </Card>
  )
}

function GrantDialog({
  userId,
  name,
  onClose,
}: {
  userId: string
  name: string
  onClose: () => void
}) {
  const rewards = useRewardsQuery({ page: 0, size: 100, status: 'ACTIVE' })
  const grant = useGrantToMemberMutation()
  const [rewardId, setRewardId] = React.useState('')
  const [note, setNote] = React.useState('')
  const [error, setError] = React.useState<string | undefined>()
  const rows = rewards.data?.content ?? []
  const chosen = rows.find((r) => r.id === rewardId)

  function run() {
    setError(undefined)
    grant
      .mutateAsync({ rewardId, userId, note })
      .then(() => {
        toast.success('Reward granted')
        onClose()
      })
      .catch((e) => setError(noticeFromError(e, 'This reward').text))
  }

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Grant a reward"
      confirmLabel="Grant"
      pending={grant.isPending}
      confirmDisabled={!rewardId}
      onConfirm={run}
    >
      <p>To {name}.</p>
      {rewards.isSuccess && rows.length === 0 ? (
        <p>No reward is on. Switch one on first.</p>
      ) : (
        <FilterSelect
          ariaLabel="Reward to grant"
          allLabel="Choose a reward"
          className="w-full"
          value={rewardId}
          onChange={setRewardId}
          options={rows.map((r) => ({ value: r.id!, label: r.name! }))}
        />
      )}
      {chosen && (
        <p>
          <RewardSentence reward={chosen} />
        </p>
      )}
      <LabelledInput
        id="user-grant-note"
        label="Note (optional)"
        value={note}
        onValueChange={setNote}
        error={error}
      />
    </ConfirmDialog>
  )
}

export { MemberRewardsCard }
