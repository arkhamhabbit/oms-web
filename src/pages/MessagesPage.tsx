import * as React from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

import { useMessagesQuery, useSwitchMessageMutation } from '@/api/messages'
import { usePermissions } from '@/auth/usePermissions'
import { Segmented } from '@/components/messages/Segmented'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'
import { isApiError, isVersionConflict } from '@/lib/api-error'
import { formatDateTime } from '@/lib/dates'
import {
  ALWAYS_ON_WHY,
  isSharedPart,
  messagePath,
  type Channel,
  type MessageSummary,
} from '@/lib/messages'

const GROUPS: { title: string; keep: (m: MessageSummary) => boolean }[] = [
  { title: 'Member emails', keep: (m) => m.audience === 'MEMBER' },
  { title: 'Staff emails', keep: (m) => m.audience === 'STAFF' },
  { title: 'Header and footer', keep: (m) => m.audience === 'EVERY_EMAIL' },
]

function SwitchCell({ message, canManage }: { message: MessageSummary; canManage: boolean }) {
  const key = { channel: message.channel as Channel, type: message.type ?? '' }
  const change = useSwitchMessageMutation(key)
  const [problem, setProblem] = React.useState<string | undefined>()
  if (!message.switchable) {
    return (
      <span title={ALWAYS_ON_WHY} className="text-sm text-muted-foreground">
        Always on
        <span className="block text-xs">{isSharedPart(message.type) ? '' : ALWAYS_ON_WHY}</span>
      </span>
    )
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <Switch
        aria-label={`${message.name} on or off`}
        checked={!!message.enabled}
        disabled={!canManage || change.isPending}
        onCheckedChange={(enabled) => {
          setProblem(undefined)
          change
            .mutateAsync({ enabled, version: message.version ?? 0 })
            .then(() => toast.success(`${message.name} switched ${enabled ? 'on' : 'off'}`))
            .catch((error) =>
              setProblem(
                isVersionConflict(error)
                  ? 'Someone else changed this message. Reload to see their version.'
                  : isApiError(error)
                    ? error.message
                    : `${message.name} could not be switched.`
              )
            )
        }}
      />
      {problem && (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      )}
    </div>
  )
}

function Row({ message, canManage }: { message: MessageSummary; canManage: boolean }) {
  const key = { channel: message.channel as Channel, type: message.type ?? '' }
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1 basis-64">
        <Link to={messagePath(key)} className="font-medium underline-offset-2 hover:underline">
          {message.name}
        </Link>
        <p className="text-xs text-muted-foreground">{message.whenSent}</p>
      </div>
      <div className="w-24">
        <Badge variant={message.edited ? 'default' : 'outline'}>
          {message.edited ? 'Edited' : 'Original'}
        </Badge>
      </div>
      <div className="w-56 text-xs text-muted-foreground">
        {message.changedAt
          ? `${message.changedByName ?? 'Someone'} · ${formatDateTime(message.changedAt)}`
          : 'Not changed since it was set up'}
      </div>
      <div className="w-40 text-right">
        <SwitchCell message={message} canManage={canManage} />
      </div>
    </li>
  )
}

function MessagesPage() {
  useBreadcrumb([{ label: 'Messages' }])
  const { has } = usePermissions()
  const canManage = has('messages.manage')
  const query = useMessagesQuery()
  const [tab, setTab] = React.useState<Channel>('PUSH')
  const all = query.data ?? []
  const shown = all.filter((m) => m.channel === tab)

  return (
    <div className="flex max-w-5xl flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Every push notification and email Habbit sends, in the words the team has set. Open one to
        change its words.
      </p>
      <Segmented
        label="Kind of message"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'PUSH', label: 'Push notifications' },
          { value: 'EMAIL', label: 'Emails' },
        ]}
      />
      {query.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          {isApiError(query.error) ? query.error.message : 'The messages could not be loaded.'}
        </p>
      )}
      {query.data && tab === 'PUSH' && (
        <Card>
          <CardContent className="pt-6">
            <ul aria-label="Push notifications" className="divide-y">
              {shown.map((m) => (
                <Row key={`${m.channel}-${m.type}`} message={m} canManage={canManage} />
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {query.data &&
        tab === 'EMAIL' &&
        GROUPS.map((group) => {
          const rows = shown.filter(group.keep)
          return (
            <Card key={group.title}>
              <CardHeader>
                <CardTitle>{group.title}</CardTitle>
                {group.title === 'Header and footer' && (
                  <CardDescription>
                    Shared by every email.{' '}
                    <Link to="/messages/layout" className="underline">
                      Font and colours
                    </Link>
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent>
                <ul aria-label={group.title} className="divide-y">
                  {rows.map((m) => (
                    <Row key={`${m.channel}-${m.type}`} message={m} canManage={canManage} />
                  ))}
                </ul>
              </CardContent>
            </Card>
          )
        })}
    </div>
  )
}

export default MessagesPage
