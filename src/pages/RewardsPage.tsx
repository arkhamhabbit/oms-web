import * as React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { PlusIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DataTable } from '@/components/data-table/DataTable'
import { FilterSelect } from '@/components/common/FilterSelect'
import { ListError } from '@/components/common/PageParts'
import { RewardGives, RewardSentence, RewardStatusBadge } from '@/components/rewards/RewardText'
import { useRewardTiers } from '@/components/rewards/reward-lookups'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'
import { usePermissions } from '@/auth/usePermissions'
import {
  useRewardsQuery,
  type Reward,
  type RewardDistribution,
  type RewardKind,
  type RewardStatus,
} from '@/api/rewards'
import {
  costText,
  REWARD_DISTRIBUTION_LABEL,
  REWARD_KIND_LABEL,
  REWARD_STATUS_LABEL,
  whoText,
} from '@/lib/rewards'
import { ANY_KIND, ANY_STATUS } from '@/lib/labels'
import { useDebounced } from '@/lib/use-debounced'
import { formatDateTime } from '@/lib/dates'

const PAGE_SIZE = 20

const optionsOf = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }))

function Counts({ reward }: { reward: Reward }) {
  const c = reward.counts ?? {}
  return (
    <div className="text-xs whitespace-nowrap">
      <div>
        {c.handedOut ?? 0} handed out
        {c.capRemaining !== undefined && c.capRemaining !== null && ` · ${c.capRemaining} left`}
      </div>
      <div className="text-muted-foreground">
        {c.claimed ?? 0} claimed · {c.used ?? 0} used · {c.expired ?? 0} expired
      </div>
    </div>
  )
}

function RewardsPage() {
  useBreadcrumb([{ label: 'Rewards' }])
  const navigate = useNavigate()
  const { has } = usePermissions()
  const { tierName } = useRewardTiers()

  const [pageIndex, setPageIndex] = React.useState(0)
  const [status, setStatus] = React.useState<RewardStatus | ''>('')
  const [kind, setKind] = React.useState<RewardKind | ''>('')
  const [distribution, setDistribution] = React.useState<RewardDistribution | ''>('')
  const [search, setSearch] = React.useState('')
  const term = useDebounced(search.trim(), 300)

  const query = useRewardsQuery({
    page: pageIndex,
    size: PAGE_SIZE,
    status: status || undefined,
    kind: kind || undefined,
    distribution: distribution || undefined,
    search: term,
  })
  const filtered = !!(status || kind || distribution || search.trim())
  const none = !filtered && query.data?.totalElements === 0

  function filter<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value)
      setPageIndex(0)
    }
  }

  const newButton = has('rewards.write') && (
    <Button asChild>
      <Link to="/rewards/new">
        <PlusIcon /> New reward
      </Link>
    </Button>
  )

  const columns: ColumnDef<Reward, unknown>[] = [
    {
      id: 'name',
      header: 'Reward',
      cell: ({ row }) => (
        <div className="w-64 whitespace-normal">
          <Link
            to={`/rewards/${row.original.id}`}
            className="font-medium hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {row.original.name}
          </Link>
          <p className="text-xs text-muted-foreground">
            <RewardSentence reward={row.original} />
          </p>
        </div>
      ),
    },
    { id: 'gives', header: 'Gives', cell: ({ row }) => <RewardGives terms={row.original} /> },
    { id: 'cost', header: 'Cost', cell: ({ row }) => costText(row.original.claimCostBits) },
    { id: 'who', header: 'Who gets it', cell: ({ row }) => whoText(row.original, tierName) },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => <RewardStatusBadge status={row.original.status} />,
    },
    {
      id: 'until',
      header: 'Offered until',
      cell: ({ row }) => formatDateTime(row.original.offeredUntil) || '—',
    },
    { id: 'counts', header: 'So far', cell: ({ row }) => <Counts reward={row.original} /> },
  ]

  if (none) {
    return (
      <div className="flex max-w-xl flex-col items-start gap-3 rounded-md border p-6">
        <h2 className="font-semibold">No rewards yet</h2>
        <p className="text-sm text-muted-foreground">
          A reward is something a member gets: Bits, Carrots, a product or a discount.
          <br />
          You decide what it costs to claim, who gets it and how long it is valid.
        </p>
        {newButton}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="w-64"
          placeholder="Search name, description or label"
          aria-label="Search rewards"
          value={search}
          onChange={(e) => filter(setSearch)(e.target.value)}
        />
        <FilterSelect
          ariaLabel="Status"
          allLabel={ANY_STATUS}
          className="w-40"
          value={status}
          onChange={filter(setStatus)}
          options={optionsOf(REWARD_STATUS_LABEL)}
        />
        <FilterSelect
          ariaLabel="Kind"
          allLabel={ANY_KIND}
          className="w-40"
          value={kind}
          onChange={filter(setKind)}
          options={optionsOf(REWARD_KIND_LABEL)}
        />
        <FilterSelect
          ariaLabel="Who gets it"
          allLabel="Any way of getting it"
          className="w-52"
          value={distribution}
          onChange={filter(setDistribution)}
          options={optionsOf(REWARD_DISTRIBUTION_LABEL)}
        />
        <div className="ml-auto">{newButton}</div>
      </div>
      {query.isError && <ListError error={query.error} what="Rewards" />}
      <DataTable
        columns={columns}
        data={query.data?.content ?? []}
        isLoading={query.isLoading}
        emptyMessage="No rewards match these filters."
        onRowClick={(reward) => navigate(`/rewards/${reward.id}`)}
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

export default RewardsPage
