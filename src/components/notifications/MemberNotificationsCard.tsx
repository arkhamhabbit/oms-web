import * as React from 'react'

import { useMemberNotificationStatusQuery, useMemberNotificationsQuery } from '@/api/notifications'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { isApiError } from '@/lib/api-error'
import { formatDateTime } from '@/lib/dates'
import {
  NO_PHONE,
  deliveryText,
  onOff,
  outcomeText,
  typeText,
  type NotificationStatus,
} from '@/lib/notifications'

const PAGE_SIZE = 10

function StatusLines({ status }: { status: NotificationStatus }) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <p className="font-medium">
        {status.hasPhone
          ? `A phone is registered${
              status.phoneReportedAt ? ` (reported ${formatDateTime(status.phoneReportedAt)})` : ''
            }`
          : NO_PHONE}
      </p>
      <p className="text-muted-foreground">
        Reminders {onOff(status.reminders)} · Rewards and offers {onOff(status.offers)} ·{' '}
        {status.chosenAt
          ? `chosen ${formatDateTime(status.chosenAt)}`
          : 'not chosen yet, so both are on'}
      </p>
    </div>
  )
}

/**
 * A member's notifications: their phone and choices, and what was decided for them and what
 * became of it. Read only — nothing here sends anything (D16.5).
 */
export function MemberNotificationsCard({ userId }: { userId: string }) {
  const [page, setPage] = React.useState(0)
  const status = useMemberNotificationStatusQuery(userId)
  const list = useMemberNotificationsQuery(userId, page, PAGE_SIZE)
  const rows = list.data?.content ?? []
  const pages = list.data?.totalPages ?? 0
  const failed = status.error ?? list.error

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notifications</CardTitle>
        <CardDescription>
          What was decided for this member, newest first, and what became of it.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            {isApiError(failed)
              ? failed.message
              : "The member's notifications could not be loaded."}
          </p>
        )}
        {status.data && <StatusLines status={status.data} />}
        {list.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : list.data && rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No notifications yet.</p>
        ) : (
          rows.length > 0 && (
            <ul aria-label="Notification list" className="text-sm">
              {rows.map((n) => (
                <li key={n.id} className="border-t py-2">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="font-medium">{typeText(n.type)}</span>
                    <span className="text-xs text-muted-foreground">
                      Decided {formatDateTime(n.decidedAt)}
                    </span>
                  </p>
                  {/* The words are filled in at release; before that there are none to show. */}
                  {n.state === 'RELEASED' && (n.title || n.body) && (
                    <p className="text-muted-foreground">
                      {n.title && <span className="block">{n.title}</span>}
                      {n.body && <span className="block">{n.body}</span>}
                    </p>
                  )}
                  <p>{outcomeText(n)}</p>
                  {!!n.deliveries?.length && (
                    <ul aria-label="Delivery reports" className="mt-1 border-l pl-3 text-xs">
                      {n.deliveries.map((d) => (
                        <li key={d.id}>
                          {deliveryText(d)} — {formatDateTime(d.attemptedAt)}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )
        )}
        {pages > 1 && (
          <div className="flex items-center gap-2 text-sm">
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
