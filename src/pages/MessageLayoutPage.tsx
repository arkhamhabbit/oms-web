import * as React from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

import { useEmailLayoutQuery, useUpdateEmailLayoutMutation } from '@/api/messages'
import { usePermissions } from '@/auth/usePermissions'
import { NoticeBanner, noticeFromError, type Notice } from '@/components/common/NoticeBanner'
import { BackLink } from '@/components/common/PageParts'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'
import { isApiError, type ApiFieldError } from '@/lib/api-error'
import {
  COLOUR_RULE,
  FONT_RULE,
  LAYOUT_NOTE,
  isColour,
  messagePath,
  type EmailLayout,
} from '@/lib/messages'

type Field = 'fontFamily' | 'textColor' | 'ruleColor' | 'headerBackground'

const FIELDS: { key: Field; label: string; rule: string; colour: boolean }[] = [
  { key: 'fontFamily', label: 'Font', rule: FONT_RULE, colour: false },
  { key: 'textColor', label: 'Text colour', rule: COLOUR_RULE, colour: true },
  { key: 'ruleColor', label: 'Rule colour', rule: COLOUR_RULE, colour: true },
  { key: 'headerBackground', label: 'Header background', rule: COLOUR_RULE, colour: true },
]

function MessageLayoutPage() {
  useBreadcrumb([{ label: 'Messages', to: '/messages' }, { label: 'Header and footer' }])
  const query = useEmailLayoutQuery()
  const [reloads, setReloads] = React.useState(0)
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <BackLink to="/messages" label="Messages" />
      <p className="text-sm text-muted-foreground">{LAYOUT_NOTE}</p>
      <Card>
        <CardHeader>
          <CardTitle>Header and footer</CardTitle>
          <CardDescription>The two shared parts are edited like any email.</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-4 text-sm">
          <Link className="underline" to={messagePath({ channel: 'EMAIL', type: 'EMAIL_HEADER' })}>
            Edit the header
          </Link>
          <Link className="underline" to={messagePath({ channel: 'EMAIL', type: 'EMAIL_FOOTER' })}>
            Edit the footer
          </Link>
        </CardContent>
      </Card>
      {query.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          {isApiError(query.error) ? query.error.message : 'The layout could not be loaded.'}
        </p>
      )}
      {query.data && (
        <LayoutForm
          key={`${query.data.version}-${reloads}`}
          record={query.data}
          onReload={() => void query.refetch().then(() => setReloads((n) => n + 1))}
        />
      )}
    </div>
  )
}

function LayoutForm({ record, onReload }: { record: EmailLayout; onReload: () => void }) {
  const canManage = usePermissions().has('messages.manage')
  const update = useUpdateEmailLayoutMutation()
  const [form, setForm] = React.useState<Record<Field, string>>({
    fontFamily: record.fontFamily ?? '',
    textColor: record.textColor ?? '',
    ruleColor: record.ruleColor ?? '',
    headerBackground: record.headerBackground ?? '',
  })
  const [errors, setErrors] = React.useState<ApiFieldError[]>([])
  const [notice, setNotice] = React.useState<Notice | undefined>()
  const dirty = FIELDS.some((f) => form[f.key] !== (record[f.key] ?? ''))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!canManage || !dirty) {
      return
    }
    setErrors([])
    setNotice(undefined)
    update
      .mutateAsync({ ...form, version: record.version ?? 0 })
      .then(() => toast.success('Header and footer settings saved'))
      .catch((error) => {
        const refused = noticeFromError(error, 'The email layout')
        if (!isApiError(error) || refused.stale || error.fieldErrors.length === 0) {
          setNotice(refused)
        } else {
          setErrors(error.fieldErrors)
        }
      })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Font and colours</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => {
            const mine = errors.filter((e) => e.field === f.key)
            const id = `layout-${f.key}`
            const badColour = f.colour && form[f.key] !== '' && !isColour(form[f.key])
            return (
              <div key={f.key} className="grid content-start gap-1.5">
                <Label htmlFor={id}>{f.label}</Label>
                <div className="flex items-center gap-2">
                  {f.colour && (
                    <input
                      type="color"
                      aria-label={`${f.label} picker`}
                      disabled={!canManage}
                      value={isColour(form[f.key]) ? form[f.key] : '#000000'}
                      onChange={(e) => {
                        setForm((p) => ({ ...p, [f.key]: e.target.value }))
                        setErrors((p) => p.filter((x) => x.field !== f.key))
                      }}
                      className="h-9 w-10 rounded border bg-background p-0.5"
                    />
                  )}
                  <Input
                    id={id}
                    value={form[f.key]}
                    disabled={!canManage}
                    aria-invalid={badColour || mine.length > 0 || undefined}
                    aria-describedby={`${id}-rule ${id}-error`}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, [f.key]: e.target.value }))
                      setErrors((p) => p.filter((x) => x.field !== f.key))
                    }}
                  />
                </div>
                <p id={`${id}-rule`} className="text-xs text-muted-foreground">
                  {f.rule}
                </p>
                <div id={`${id}-error`}>
                  {mine.map((e) => (
                    <p key={e.message} className="text-sm text-destructive">
                      {e.message}
                    </p>
                  ))}
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>
      {notice && (
        <NoticeBanner notice={notice} onReload={onReload} onDismiss={() => setNotice(undefined)} />
      )}
      {canManage ? (
        <div>
          <Button type="submit" disabled={!dirty || update.isPending}>
            Save
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Changing these needs <code>messages.manage</code>
        </p>
      )}
    </form>
  )
}

export default MessageLayoutPage
