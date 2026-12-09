import * as React from 'react'
import { Link } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable, type ServerPagination } from '@/components/data-table/DataTable'
import { RevokeDialog } from '@/components/rewards/RevokeDialog'
import { RewardGives } from '@/components/rewards/RewardText'
import { useRewardTiers } from '@/components/rewards/reward-lookups'
import { usePermissions } from '@/auth/usePermissions'
import type { MemberReward } from '@/api/rewards'
import { canRevoke, MEMBER_REWARD_STATUS_LABEL, sourceText } from '@/lib/rewards'
import { formatDateTime } from '@/lib/dates'

function Dates({ row }: { row: MemberReward }) {
  const lines: [string, string | undefined][] = [
    ['Given', row.grantedAt],
    ['Claim by', row.status === 'NEW' ? row.claimBy : undefined],
    ['Claimed', row.claimedAt],
    ['Use by', row.status === 'CLAIMED' ? row.useBy : undefined],
    ['Used', row.usedAt],
    ['Expired', row.expiredAt],
    ['Revoked', row.revokedAt],
  ]
  return (
    <div className="text-xs whitespace-nowrap">
      {lines
        .filter(([, at]) => at)
        .map(([label, at]) => (
          <div key={label}>
            <span className="text-muted-foreground">{label}</span> {formatDateTime(at)}
          </div>
        ))}
    </div>
  )
}

/** Members' rewards: one reward's holders (`by="member"`), or one member's (`by="reward"`). */
function MemberRewardsTable({
  by,
  rows,
  isLoading,
  emptyMessage,
  serverPagination,
}: {
  by: 'member' | 'reward'
  rows: MemberReward[]
  isLoading: boolean
  emptyMessage: string
  serverPagination: ServerPagination
}) {
  const { has } = usePermissions()
  const { tierName } = useRewardTiers()
  const [target, setTarget] = React.useState<MemberReward | undefined>()

  const subject: ColumnDef<MemberReward, unknown> =
    by === 'member'
      ? {
          id: 'member',
          header: 'Member',
          cell: ({ row }) => (
            <Link to={`/users/${row.original.userId}`} className="hover:underline">
              <span className="font-medium">{row.original.memberName ?? 'No name'}</span>
              <span className="block font-mono text-xs">{row.original.memberMobile}</span>
            </Link>
          ),
        }
      : {
          id: 'reward',
          header: 'Reward',
          cell: ({ row }) => (
            <>
              <Link
                to={`/rewards/${row.original.rewardId}`}
                className="font-medium hover:underline"
              >
                {row.original.rewardName}
              </Link>
              <span className="block text-xs text-muted-foreground">
                <RewardGives terms={row.original} />
              </span>
            </>
          ),
        }

  const columns: ColumnDef<MemberReward, unknown>[] = [
    subject,
    { id: 'source', header: 'How', cell: ({ row }) => sourceText(row.original, tierName) },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <>
          <Badge variant="outline">
            {row.original.status && MEMBER_REWARD_STATUS_LABEL[row.original.status]}
          </Badge>
          {row.original.orderId && (
            <Link
              to={`/orders/${row.original.orderId}`}
              className="block max-w-48 text-xs whitespace-normal underline underline-offset-2"
            >
              {row.original.status === 'CLAIMED'
                ? `In order ${row.original.orderNumber} — awaiting payment`
                : `Used in order ${row.original.orderNumber}`}
            </Link>
          )}
          {row.original.revokeReason && (
            <span className="block max-w-48 whitespace-normal text-xs text-muted-foreground">
              {row.original.revokeReason}
            </span>
          )}
          {has('rewards.grant') && canRevoke(row.original) && (
            <Button
              size="sm"
              variant="outline"
              className="mt-1 flex"
              onClick={() => setTarget(row.original)}
            >
              Revoke
            </Button>
          )}
        </>
      ),
    },
    { id: 'dates', header: 'Dates', cell: ({ row }) => <Dates row={row.original} /> },
  ]

  return (
    <>
      <DataTable
        columns={columns}
        data={rows}
        isLoading={isLoading}
        emptyMessage={emptyMessage}
        serverPagination={serverPagination}
      />
      {target && <RevokeDialog target={target} onClose={() => setTarget(undefined)} />}
    </>
  )
}

export { MemberRewardsTable }
