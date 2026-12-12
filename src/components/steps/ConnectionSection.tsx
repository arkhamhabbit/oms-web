import * as React from 'react'

import { useMemberStepReadingsQuery, type StepStatus } from '@/api/steps'
import { usePermissions } from '@/auth/usePermissions'
import { DisconnectDialog } from '@/components/steps/DisconnectDialog'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/dates'
import {
  ENTERED_BY_TEST_FEED,
  PLATFORM_TEXT,
  connectionEventText,
  enteredByTestFeed,
} from '@/lib/steps'

/** A member's phone connection as it stands, every change to it, and the team's disconnect. */
export function ConnectionSection({ userId, status }: { userId: string; status: StepStatus }) {
  const { has } = usePermissions()
  const [disconnecting, setDisconnecting] = React.useState(false)
  const connected = !!status.connected
  // Every day's readings, not just the month shown below: only needed to explain "Not connected".
  const readings = useMemberStepReadingsQuery(userId, undefined, undefined, !connected)
  const history = status.connectionHistory ?? []

  return (
    <section aria-label="Connection" className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Connection</h3>
      <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
        <div>
          <p className="font-medium">{connected ? 'Connected' : 'Not connected'}</p>
          {connected && (
            <p>
              {status.platform ? PLATFORM_TEXT[status.platform] : ''}
              {status.connectedAt ? `, since ${formatDateTime(status.connectedAt)}` : ''}
            </p>
          )}
          {!connected && status.disconnectedAt && (
            <p>Ended {formatDateTime(status.disconnectedAt)}</p>
          )}
          {enteredByTestFeed(connected, readings.data ?? []) && <p>{ENTERED_BY_TEST_FEED}</p>}
          {status.lastDataAt && (
            <p className="text-xs text-muted-foreground">
              Last data {formatDateTime(status.lastDataAt)}
            </p>
          )}
          {status.deviceEarnPaidAt && (
            <p className="text-xs text-muted-foreground">
              Device-connected Bits paid {formatDateTime(status.deviceEarnPaidAt)}
            </p>
          )}
        </div>
        {connected && has('steps.correct') && (
          <Button size="sm" variant="outline" onClick={() => setDisconnecting(true)}>
            Disconnect
          </Button>
        )}
      </div>
      {history.length > 0 && (
        <ul aria-label="Connection history" className="text-sm">
          {history.map((event) => (
            <li key={event.id} className="border-t py-1">
              {formatDateTime(event.occurredAt)} — {connectionEventText(event)}
              {event.actorKind === 'TEAM' && event.reason ? `: ${event.reason}` : ''}
            </li>
          ))}
        </ul>
      )}
      {disconnecting && (
        <DisconnectDialog userId={userId} onClose={() => setDisconnecting(false)} />
      )}
    </section>
  )
}
