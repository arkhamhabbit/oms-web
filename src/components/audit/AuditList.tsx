import * as React from 'react'
import type { ColumnDef } from '@tanstack/react-table'

import { DataTable } from '@/components/data-table/DataTable'
import { Badge } from '@/components/ui/badge'
import { useAuditEntriesQuery, type AuditEntry, type AuditListParams } from '@/api/audit'
import { useRewardHistoryQuery } from '@/api/rewards'
import { titleCaseCode } from '@/lib/labels'
import { isApiError } from '@/lib/api-error'
import { diffSnapshots, formatDiffValue, type DiffRow } from '@/lib/audit-diff'
import { cn } from '@/lib/utils'
import { formatDateTime } from '@/lib/dates'

const PAGE_SIZE = 25

/**
 * The log has no FK to team members (D3.8): an actor may have been removed since, or the
 * write may have been the system's own. The snapshot email is what was true at the time.
 */
function ActorCell({ entry }: { entry: AuditEntry }) {
  if (entry.actorType === 'SYSTEM') {
    return <Badge variant="outline">System</Badge>
  }
  if (entry.actorEmail) {
    return <span>{entry.actorEmail}</span>
  }
  if (entry.actorId) {
    return (
      <span className="text-muted-foreground" title={entry.actorId}>
        Unknown member ({entry.actorId.slice(0, 8)}…)
      </span>
    )
  }
  return <span className="text-muted-foreground">Unknown actor</span>
}

const DIFF_STYLE: Record<DiffRow['kind'], string> = {
  added: 'bg-green-500/10',
  removed: 'bg-red-500/10',
  changed: 'bg-amber-500/10',
  unchanged: '',
}

function DiffView({ entry }: { entry: AuditEntry }) {
  const [showUnchanged, setShowUnchanged] = React.useState(false)
  const all = diffSnapshots(entry.before, entry.after)
  const changed = all.filter((r) => r.kind !== 'unchanged')
  const rows = showUnchanged ? all : changed

  return (
    <div className="flex flex-col gap-2 p-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {entry.ip && <span>IP {entry.ip}</span>}
        {entry.traceId && <span>Trace {entry.traceId}</span>}
        {entry.entityId && <span>Entity {entry.entityId}</span>}
        {all.length > changed.length && (
          <button
            type="button"
            className="text-brand-teal-deepest underline-offset-2 hover:underline"
            onClick={() => setShowUnchanged((v) => !v)}
          >
            {showUnchanged ? 'Hide' : 'Show'} {all.length - changed.length} unchanged field
            {all.length - changed.length === 1 ? '' : 's'}
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">
          {all.length === 0
            ? 'No before/after snapshot was recorded for this entry.'
            : 'Nothing changed in the recorded snapshot.'}
        </p>
      ) : (
        <table className="w-full table-fixed text-left">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="w-1/4 py-1 pr-2 font-medium">Field</th>
              <th className="w-3/8 py-1 pr-2 font-medium">Before</th>
              <th className="py-1 font-medium">After</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.field} className={cn('align-top', DIFF_STYLE[row.kind])}>
                <td className="py-1 pr-2 font-mono text-xs">{row.field}</td>
                <td className="break-all py-1 pr-2 font-mono text-xs">
                  {row.kind === 'added' ? '—' : formatDiffValue(row.before)}
                </td>
                <td className="break-all py-1 font-mono text-xs">
                  {row.kind === 'removed' ? '—' : formatDiffValue(row.after)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** The audit log's table for one set of filters. Give it a `key` of the filters to restart paging. */
function AuditList({
  filters,
  rewardHistoryOf,
  emptyMessage = 'No audit entries match these filters.',
}: {
  filters: Omit<AuditListParams, 'page' | 'size'>
  /** A reward's id: show `GET /api/admin/rewards/{id}/history` (grants and batches too). */
  rewardHistoryOf?: string
  emptyMessage?: string
}) {
  const [pageIndex, setPageIndex] = React.useState(0)
  const audit = useAuditEntriesQuery(
    { page: pageIndex, size: PAGE_SIZE, ...filters },
    !rewardHistoryOf
  )
  const history = useRewardHistoryQuery(
    rewardHistoryOf ?? '',
    pageIndex,
    PAGE_SIZE,
    !!rewardHistoryOf
  )
  const query = (rewardHistoryOf ? history : audit) as typeof audit

  const columns: ColumnDef<AuditEntry, unknown>[] = [
    {
      id: 'occurredAt',
      header: 'When',
      cell: ({ row }) => formatDateTime(row.original.occurredAt),
    },
    { id: 'actor', header: 'Actor', cell: ({ row }) => <ActorCell entry={row.original} /> },
    {
      id: 'action',
      header: 'Action',
      cell: ({ row }) => <code className="text-xs">{row.original.action}</code>,
    },
    {
      id: 'entityType',
      header: 'Entity',
      cell: ({ row }) => (row.original.entityType ? titleCaseCode(row.original.entityType) : ''),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          {isApiError(query.error) ? query.error.message : 'The audit log could not be loaded.'}
        </p>
      )}

      <DataTable
        columns={columns}
        data={query.data?.content ?? []}
        isLoading={query.isLoading}
        emptyMessage={emptyMessage}
        renderSubRow={(entry) => <DiffView entry={entry} />}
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

export { AuditList }
