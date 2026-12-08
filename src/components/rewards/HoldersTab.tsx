import * as React from 'react'

import { FilterSelect } from '@/components/common/FilterSelect'
import { ListError } from '@/components/common/PageParts'
import { MemberRewardsTable } from '@/components/rewards/MemberRewardsTable'
import { useRewardHoldersQuery, type MemberRewardStatus } from '@/api/rewards'
import { MEMBER_REWARD_STATUS_LABEL } from '@/lib/rewards'
import { ANY_STATUS } from '@/lib/labels'

const PAGE_SIZE = 20

const STATUS_OPTIONS = (
  Object.entries(MEMBER_REWARD_STATUS_LABEL) as [MemberRewardStatus, string][]
).map(([value, label]) => ({ value, label }))

function HoldersTab({ rewardId }: { rewardId: string }) {
  const [pageIndex, setPageIndex] = React.useState(0)
  const [status, setStatus] = React.useState<MemberRewardStatus | ''>('')
  const query = useRewardHoldersQuery(rewardId, {
    page: pageIndex,
    size: PAGE_SIZE,
    status: status || undefined,
  })

  return (
    <div className="flex flex-col gap-3">
      <FilterSelect
        ariaLabel="Holder status"
        allLabel={ANY_STATUS}
        value={status}
        onChange={(next) => {
          setStatus(next)
          setPageIndex(0)
        }}
        options={STATUS_OPTIONS}
      />
      {query.isError && <ListError error={query.error} what="Holders" />}
      <MemberRewardsTable
        by="member"
        rows={query.data?.content ?? []}
        isLoading={query.isLoading}
        emptyMessage={status ? 'No holder has this status.' : 'No one holds this reward yet.'}
        serverPagination={{
          pageIndex,
          pageSize: PAGE_SIZE,
          pageCount: query.data?.totalPages ?? 0,
          totalElements: query.data?.totalElements ?? 0,
          onPageIndexChange: setPageIndex,
        }}
      />
    </div>
  )
}

export { HoldersTab }
