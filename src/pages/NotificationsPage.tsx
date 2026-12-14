import * as React from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

import {
  useNotificationSettingsQuery,
  useUpdateNotificationSettingsMutation,
} from '@/api/notifications'
import { usePermissions } from '@/auth/usePermissions'
import { NoticeBanner, noticeFromError, type Notice } from '@/components/common/NoticeBanner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'
import { isApiError, type ApiFieldError } from '@/lib/api-error'
import { formatDateTime } from '@/lib/dates'
import { describeFieldError } from '@/lib/field-labels'
import {
  NOTIFICATION_GROUPS,
  NOTIFICATION_WORDING,
  type NotificationType,
} from '@/lib/notification-wording'
import {
  CHANGES_APPLY,
  MEMBERS_CHOICE,
  NOTIFICATION_SETTINGS_LABELS,
  QUIET_HOURS_MEANS,
  TIMING_FIELDS,
  switchOfField,
  toSettingsForm,
  toSettingsRequest,
  wholeNumber,
  type NotificationSettings,
  type TimingField,
} from '@/lib/notifications'

const TYPES = Object.keys(NOTIFICATION_WORDING) as NotificationType[]

function NotificationsPage() {
  useBreadcrumb([{ label: 'Notifications' }])
  const query = useNotificationSettingsQuery()
  // Bumped by Reload so the form is rebuilt from the server's record even if its version matched.
  const [reloads, setReloads] = React.useState(0)

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="flex flex-col gap-1 text-sm text-muted-foreground">
        <p>{MEMBERS_CHOICE}</p>
        <p>{QUIET_HOURS_MEANS}</p>
      </div>
      {query.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          {isApiError(query.error)
            ? query.error.message
            : 'The notification settings could not be loaded.'}
        </p>
      )}
      {query.data && (
        <SettingsForm
          key={`${query.data.version}-${reloads}`}
          record={query.data}
          onReload={() => {
            void query.refetch().then(() => setReloads((n) => n + 1))
          }}
        />
      )}
    </div>
  )
}

function FieldErrors({ id, errors }: { id: string; errors: ApiFieldError[] }) {
  if (errors.length === 0) {
    return null
  }
  return (
    <div id={id}>
      {errors.map((e) => (
        <p key={e.message} className="text-sm text-destructive">
          {e.message}
        </p>
      ))}
    </div>
  )
}

function SettingsForm({
  record,
  onReload,
}: {
  record: NotificationSettings
  onReload: () => void
}) {
  const { has } = usePermissions()
  const canManage = has('notifications.manage')
  const update = useUpdateNotificationSettingsMutation()
  const [form, setForm] = React.useState(() => toSettingsForm(record))
  const [fieldErrors, setFieldErrors] = React.useState<ApiFieldError[]>([])
  const [notice, setNotice] = React.useState<Notice | undefined>()
  const request = toSettingsRequest(form, record.version ?? 0)

  function setSwitch(type: string, on: boolean) {
    setForm((f) => ({ ...f, switches: { ...f.switches, [type]: on } }))
    setFieldErrors((prev) => prev.filter((e) => switchOfField(e.field) !== type))
  }

  function setTiming(key: TimingField, value: string) {
    setForm((f) => ({ ...f, timing: { ...f.timing, [key]: value } }))
    // the sentence belonged to what was typed before
    setFieldErrors((prev) => prev.filter((e) => e.field !== key))
  }

  function save(event: React.FormEvent) {
    event.preventDefault()
    if (!canManage || !request) {
      return
    }
    setNotice(undefined)
    setFieldErrors([])
    update
      .mutateAsync(request)
      .then(() => toast.success('Notification settings saved'))
      .catch((error) => {
        const refused = noticeFromError(error, 'The notification settings')
        if (!isApiError(error) || refused.stale || error.fieldErrors.length === 0) {
          setNotice(refused)
        } else {
          setFieldErrors(error.fieldErrors)
        }
      })
  }

  const errorsFor = (key: TimingField) => fieldErrors.filter((e) => e.field === key)
  const switchErrors = (type: string) => fieldErrors.filter((e) => switchOfField(e.field) === type)
  // Whatever has no control of its own is shown beside Save.
  const unplaced = fieldErrors.filter((e) => {
    const type = switchOfField(e.field)
    return type
      ? !TYPES.includes(type as NotificationType)
      : !TIMING_FIELDS.some((f) => f.key === e.field)
  })

  return (
    <form className="flex flex-col gap-4" onSubmit={save} noValidate>
      {NOTIFICATION_GROUPS.map(({ group, title }) => (
        <Card key={group}>
          <CardHeader>
            <CardTitle>{title}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {TYPES.filter((type) => NOTIFICATION_WORDING[type].group === group).map((type) => {
              const wording = NOTIFICATION_WORDING[type]
              const id = `notify-${type}`
              const errors = switchErrors(type)
              return (
                <div key={type} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="flex-1">
                    <Label htmlFor={id}>{wording.label}</Label>
                    <p className="text-xs text-muted-foreground">{wording.when}</p>
                    <div
                      data-testid={`wording-${type}`}
                      className="mt-2 rounded-md bg-muted p-2 text-sm"
                    >
                      <p className="font-medium">{wording.title}</p>
                      <p>{wording.body}</p>
                    </div>
                    <FieldErrors id={`${id}-error`} errors={errors} />
                  </div>
                  <Switch
                    id={id}
                    checked={!!form.switches[type]}
                    disabled={!canManage}
                    onCheckedChange={(on) => setSwitch(type, on)}
                    aria-describedby={errors.length > 0 ? `${id}-error` : undefined}
                  />
                </div>
              )
            })}
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader>
          <CardTitle>Times</CardTitle>
          <CardDescription>All times are India time.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {TIMING_FIELDS.map((field) => {
            const id = `notify-${field.key}`
            const errors = errorsFor(field.key)
            const value = form.timing[field.key]
            const notANumber = field.kind === 'number' && wholeNumber(value) === null
            return (
              <div key={field.key} className="grid content-start gap-1.5">
                <Label htmlFor={id}>{field.label}</Label>
                <Input
                  id={id}
                  type={field.kind === 'time' ? 'time' : 'text'}
                  inputMode={field.kind === 'number' ? 'numeric' : undefined}
                  value={value}
                  onChange={(e) => setTiming(field.key, e.target.value)}
                  disabled={!canManage}
                  aria-invalid={notANumber || errors.length > 0 ? true : undefined}
                  aria-describedby={errors.length > 0 ? `${id}-error` : undefined}
                />
                <p className="text-xs text-muted-foreground">{field.help}</p>
                {notANumber && <p className="text-sm text-destructive">Enter a whole number.</p>}
                <FieldErrors id={`${id}-error`} errors={errors} />
              </div>
            )
          })}
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">{CHANGES_APPLY}</p>

      {notice && (
        <NoticeBanner notice={notice} onReload={onReload} onDismiss={() => setNotice(undefined)} />
      )}
      {unplaced.length > 0 && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
        >
          {unplaced.map((e) => (
            <p key={`${e.field}-${e.message}`}>
              {describeFieldError(e, NOTIFICATION_SETTINGS_LABELS)}
            </p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {canManage ? (
          <Button type="submit" disabled={!request || update.isPending}>
            Save
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            Changing these needs <code>notifications.manage</code>
          </p>
        )}
        {record.updatedAt && (
          <p className="text-sm text-muted-foreground">
            Last changed on {formatDateTime(record.updatedAt)}.
          </p>
        )}
        {has('audit.read') && (
          <Link to="/audit?entityType=notification_settings" className="text-sm underline">
            History
          </Link>
        )}
      </div>
    </form>
  )
}

export default NotificationsPage
