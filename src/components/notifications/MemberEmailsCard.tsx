import * as React from 'react'

import { useMemberEmailsQuery } from '@/api/messages'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { isApiError } from '@/lib/api-error'
import { formatDateTime } from '@/lib/dates'
import { memberEmailText } from '@/lib/messages'

const PAGE_SIZE = 10

export const FELL_BACK_NOTE =
  'The original wording was used because the edited wording could not be rendered.'

/** The emails decided for a member and what became of each. Read only. */
export function MemberEmailsCard({ userId }: { userId: string }) {
  const [page, setPage] = React.useState(0)
  const list = useMemberEmailsQuery(userId, page, PAGE_SIZE)
  const rows = list.data?.content ?? []
  const pages = list.data?.totalPages ?? 0

  return (
    <Card>
      <CardHeader>
        <CardTitle>Emails</CardTitle>
        <CardDescription>
          The emails decided for this member, newest first, and what became of them.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {list.isError && (
          <p role="alert" className="text-sm text-destructive">
            {isApiError(list.error)
              ? list.error.message
              : "The member's emails could not be loaded."}
          </p>
        )}
        {list.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : list.data && rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No emails yet.</p>
        ) : (
          rows.length > 0 && (
            <ul aria-label="Email list" className="text-sm">
              {rows.map((e) => (
                <li key={e.id} className="border-t py-2">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="font-medium">{e.name}</span>
                    <span className="text-xs text-muted-foreground">
                      Decided {formatDateTime(e.decidedAt)}
                    </span>
                  </p>
                  <p>{memberEmailText(e)}</p>
                  <p className="text-xs text-muted-foreground">
                    {e.address ? `To ${e.address}` : 'No address yet'} · {e.attempts ?? 0}{' '}
                    {e.attempts === 1 ? 'attempt' : 'attempts'}
                    {e.concludedAt ? ` · ${formatDateTime(e.concludedAt)}` : ''}
                  </p>
                  {e.fellBack && <p className="text-xs text-amber-700">{FELL_BACK_NOTE}</p>}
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
