import * as React from 'react'
import { useBlocker, useParams } from 'react-router-dom'
import { toast } from 'sonner'

import { useProfileQuery } from '@/api/auth'
import {
  usePreviewMutation,
  useMessageQuery,
  useRestoreOriginalMutation,
  useRestoreRevisionMutation,
  useRevisionQuery,
  useRevisionsQuery,
  useSaveMessageMutation,
  useTestSendMutation,
} from '@/api/messages'
import { usePermissions } from '@/auth/usePermissions'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { NoticeBanner, noticeFromError, type Notice } from '@/components/common/NoticeBanner'
import { BackLink } from '@/components/common/PageParts'
import EmailBodyEditor, { type EmailBodyEditorHandle } from '@/components/messages/EmailBodyEditor'
import { EmailPreview, PushPreview } from '@/components/messages/MessagePreview'
import { VariablesPanel } from '@/components/messages/VariablesPanel'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'
import { isApiError, isVersionConflict, type ApiError } from '@/lib/api-error'
import { formatDateTime } from '@/lib/dates'
import { useDebounced } from '@/lib/use-debounced'
import {
  countOf,
  initialMode,
  offeredFor,
  placeholder,
  refusedLine,
  rememberMode,
  testSendText,
  type EditorMode,
  type Message,
  type MessageKey,
  type TestSendResult,
} from '@/lib/messages'

const PREVIEW_DELAY_MS = 600

function Counted({
  id,
  label,
  count,
  limit,
}: {
  id: string
  label: string
  count: number
  limit?: number
}) {
  const over = !!limit && count > limit
  return (
    <p id={id} className={over ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
      {label}: {count}
      {limit ? ` of ${limit}` : ''}
    </p>
  )
}

function Sentences({ id, messages }: { id: string; messages: string[] }) {
  if (messages.length === 0) {
    return null
  }
  return (
    <div id={id} role="alert">
      {messages.map((m) => (
        <p key={m} className="text-sm text-destructive">
          {m}
        </p>
      ))}
    </div>
  )
}

function MessageEditPage() {
  const params = useParams()
  const channel = params.channel?.toUpperCase() === 'EMAIL' ? 'EMAIL' : 'PUSH'
  const key: MessageKey = { channel, type: params.type ?? '' }
  const query = useMessageQuery(key)
  const [reloads, setReloads] = React.useState(0)
  useBreadcrumb([{ label: 'Messages', to: '/messages' }, { label: query.data?.name ?? key.type }])

  return (
    <div className="flex flex-col gap-4">
      <BackLink to="/messages" label="Messages" />
      {query.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          {isApiError(query.error) ? query.error.message : 'This message could not be loaded.'}
        </p>
      )}
      {query.data && (
        <EditForm
          key={`${query.data.version}-${reloads}`}
          record={query.data}
          messageKey={key}
          onReload={() => void query.refetch().then(() => setReloads((n) => n + 1))}
        />
      )}
    </div>
  )
}

function EditForm({
  record,
  messageKey: key,
  onReload,
}: {
  record: Message
  messageKey: MessageKey
  onReload: () => void
}) {
  const { has } = usePermissions()
  const canManage = has('messages.manage')
  const isEmail = key.channel === 'EMAIL'
  const hasSubject = (record.titleLimit ?? 0) > 0
  const save = useSaveMessageMutation(key)
  const previewCall = usePreviewMutation(key)
  const body = React.useRef<EmailBodyEditorHandle>(null)
  const titleInput = React.useRef<HTMLInputElement>(null)
  const bodyInput = React.useRef<HTMLTextAreaElement>(null)

  const [title, setTitle] = React.useState(record.title ?? '')
  const [text, setText] = React.useState(record.body ?? '')
  const [mode, setMode] = React.useState<EditorMode>(() =>
    initialMode(key, record.revision, record.body ?? '', record.edited)
  )
  const [refusal, setRefusal] = React.useState<ApiError | undefined>()
  const [notice, setNotice] = React.useState<Notice | undefined>()
  const [typedKept, setTypedKept] = React.useState(false)
  const [historyOpen, setHistoryOpen] = React.useState(false)
  const [testOpen, setTestOpen] = React.useState(false)
  const [testResult, setTestResult] = React.useState<TestSendResult | string | undefined>()
  const lastField = React.useRef<'title' | 'body'>('body')

  const dirty = title !== (record.title ?? '') || text !== (record.body ?? '')

  // Leaving with unsaved changes asks first; closing the tab gets the browser's own prompt.
  const blocker = useBlocker(dirty && !save.isPending)
  React.useEffect(() => {
    if (!dirty) {
      return
    }
    const handler = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  // The preview follows the words as they are typed, after a short pause.
  const settledTitle = useDebounced(title, PREVIEW_DELAY_MS)
  const settledText = useDebounced(text, PREVIEW_DELAY_MS)
  const previewMutate = previewCall.mutate
  React.useEffect(() => {
    previewMutate(
      { title: settledTitle, body: settledText },
      {
        onSuccess: () => setRefusal(undefined),
        onError: (error) => setRefusal(isApiError(error) ? error : undefined),
      }
    )
  }, [settledTitle, settledText, previewMutate])

  const fieldMessages = (field: 'title' | 'body') =>
    (refusal?.fieldErrors ?? []).filter((e) => e.field === field).map((e) => e.message ?? '')
  const titleErrors = fieldMessages('title')
  const bodyErrors = fieldMessages('body')
  const otherErrors = refusal
    ? refusal.fieldErrors.length === 0
      ? [refusal.message]
      : refusal.fieldErrors
          .filter((e) => e.field !== 'title' && e.field !== 'body')
          .map((e) => e.message ?? '')
    : []
  const markedLine = isEmail ? refusedLine(bodyErrors[0]) : undefined

  function insert(name: string) {
    if (isEmail && lastField.current === 'body') {
      body.current?.insertText(placeholder(name))
      return
    }
    const el = lastField.current === 'title' ? titleInput.current : bodyInput.current
    if (!el) {
      return
    }
    const start = el.selectionStart ?? el.value.length
    const end = el.selectionEnd ?? start
    const next = el.value.slice(0, start) + placeholder(name) + el.value.slice(end)
    if (el === titleInput.current) {
      setTitle(next)
    } else {
      setText(next)
    }
    const caret = start + placeholder(name).length
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(caret, caret)
    })
  }

  function doSave(event: React.FormEvent) {
    event.preventDefault()
    if (!canManage || !dirty) {
      return
    }
    setNotice(undefined)
    setTypedKept(false)
    save
      .mutateAsync({ title, body: text, version: record.version ?? 0 })
      .then((saved) => {
        rememberMode(key, saved.revision, mode)
        toast.success(`${record.name} saved`)
      })
      .catch((error) => {
        if (isVersionConflict(error)) {
          setNotice({
            text: 'Someone else changed this message. Reload to see their version.',
            traceId: isApiError(error) ? error.traceId : undefined,
            stale: true,
          })
          setTypedKept(true)
        } else if (isApiError(error) && error.fieldErrors.length > 0) {
          setRefusal(error)
        } else {
          setNotice(noticeFromError(error, 'This message'))
        }
      })
  }

  const profile = useProfileQuery()
  const testSend = useTestSendMutation(key)
  function sendTest() {
    setTestResult(undefined)
    testSend
      .mutateAsync({ title, body: text })
      .then((result) => setTestResult(result))
      .catch((error) => {
        if (isApiError(error) && error.fieldErrors.length > 0) {
          setRefusal(error)
          setTestResult('Not sent — the words are refused; see the sentence beside the field.')
        } else {
          setTestResult(isApiError(error) ? error.message : 'The test could not be sent.')
        }
      })
      .finally(() => setTestOpen(false))
  }

  const offeredTitle = offeredFor(record.variables, 'plain')
  const variables = isEmail ? record.variables : offeredTitle

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <form className="flex min-w-0 flex-col gap-4" onSubmit={doSave} noValidate>
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{record.name}</CardTitle>
              <Badge variant={record.edited ? 'default' : 'outline'}>
                {record.edited ? 'Edited' : 'Original'}
              </Badge>
            </div>
            <CardDescription>
              {record.description} {record.whenSent}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {hasSubject && (
              <div className="grid gap-1.5">
                <Label htmlFor="message-title">{isEmail ? 'Subject' : 'Title'}</Label>
                <Input
                  id="message-title"
                  ref={titleInput}
                  value={title}
                  disabled={!canManage}
                  onFocus={() => (lastField.current = 'title')}
                  onChange={(e) => setTitle(e.target.value)}
                  aria-invalid={titleErrors.length > 0 || undefined}
                  aria-describedby="message-title-count message-title-error"
                />
                <Counted
                  id="message-title-count"
                  label="Characters"
                  count={countOf(title)}
                  limit={record.titleLimit}
                />
                <Sentences id="message-title-error" messages={titleErrors} />
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor={isEmail ? undefined : 'message-body'}>
                {isEmail ? 'Body' : 'Message'}
              </Label>
              {isEmail ? (
                <EmailBodyEditor
                  ref={body}
                  value={text}
                  onChange={(next) => {
                    lastField.current = 'body'
                    setText(next)
                  }}
                  mode={mode}
                  onModeChange={setMode}
                  disabled={!canManage}
                  markedLine={markedLine}
                  invalid={bodyErrors.length > 0}
                  describedBy="message-body-error"
                />
              ) : (
                <>
                  <textarea
                    id="message-body"
                    ref={bodyInput}
                    rows={3}
                    value={text}
                    disabled={!canManage}
                    onFocus={() => (lastField.current = 'body')}
                    onChange={(e) => setText(e.target.value)}
                    aria-invalid={bodyErrors.length > 0 || undefined}
                    aria-describedby="message-body-count message-body-error"
                    className="rounded-md border bg-background p-2 text-sm"
                  />
                  <Counted
                    id="message-body-count"
                    label="Characters"
                    count={countOf(text)}
                    limit={record.bodyLimit}
                  />
                </>
              )}
              <Sentences id="message-body-error" messages={bodyErrors} />
            </div>
            <Sentences id="message-other-error" messages={otherErrors} />
          </CardContent>
        </Card>

        {notice && (
          <NoticeBanner
            notice={notice}
            onReload={onReload}
            onDismiss={() => setNotice(undefined)}
          />
        )}
        {typedKept && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">What you typed</CardTitle>
              <CardDescription>Copy it before you reload; reloading replaces it.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {hasSubject && <Input readOnly aria-label="What you typed: title" value={title} />}
              <textarea
                readOnly
                aria-label="What you typed: body"
                rows={6}
                value={text}
                className="rounded-md border bg-muted p-2 font-mono text-xs"
              />
            </CardContent>
          </Card>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {canManage ? (
            <Button type="submit" disabled={!dirty || save.isPending}>
              Save
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">
              Changing this needs <code>messages.manage</code>
            </p>
          )}
          {canManage && isEmail && hasSubject && (
            <Button type="button" variant="outline" onClick={() => setTestOpen(true)}>
              Send a test to me
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => setHistoryOpen(true)}>
            History
          </Button>
          <span className="text-xs text-muted-foreground">
            Version {record.version}
            {record.changedAt
              ? ` · changed ${formatDateTime(record.changedAt)} by ${record.changedByName ?? 'someone'}`
              : ''}
          </span>
        </div>
        {testResult && (
          <p role="status" className="text-sm">
            {typeof testResult === 'string' ? testResult : testSendText(testResult)}
          </p>
        )}
      </form>

      <div className="flex min-w-0 flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Variables</CardTitle>
            <CardDescription>
              Click Insert to put one at the cursor. Only these can be used here.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <VariablesPanel variables={variables ?? []} disabled={!canManage} onInsert={insert} />
          </CardContent>
        </Card>
      </div>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">Preview</CardTitle>
          <CardDescription>With sample values; it follows what you type.</CardDescription>
        </CardHeader>
        <CardContent>
          {isEmail ? (
            <EmailPreview preview={previewCall.data} pending={previewCall.isPending} />
          ) : (
            <PushPreview preview={previewCall.data} />
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={testOpen}
        onOpenChange={setTestOpen}
        title="Send a test email"
        confirmLabel="Send the test"
        pending={testSend.isPending}
        onConfirm={sendTest}
      >
        <p>
          The test goes to <strong>{profile.data?.email ?? 'your own address'}</strong>, the address
          you are signed in with. It uses the words as they are on screen, saved or not.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => !open && blocker.state === 'blocked' && blocker.reset()}
        title="Leave without saving?"
        confirmLabel="Leave"
        destructive
        onConfirm={() => blocker.state === 'blocked' && blocker.proceed()}
      >
        <p>You have changes to this message that are not saved. Leaving loses them.</p>
      </ConfirmDialog>

      {historyOpen && (
        <HistoryDialog
          messageKey={key}
          record={record}
          canManage={canManage}
          onClose={() => setHistoryOpen(false)}
        />
      )}
    </div>
  )
}

function HistoryDialog({
  messageKey: key,
  record,
  canManage,
  onClose,
}: {
  messageKey: MessageKey
  record: Message
  canManage: boolean
  onClose: () => void
}) {
  const list = useRevisionsQuery(key)
  const [open, setOpen] = React.useState<number | undefined>()
  const [confirm, setConfirm] = React.useState<'revision' | 'original' | undefined>()
  const [problem, setProblem] = React.useState<string | undefined>()
  const one = useRevisionQuery(key, open)
  const restore = useRestoreRevisionMutation(key)
  const original = useRestoreOriginalMutation(key)
  const alreadyOriginal = !record.edited

  function done(label: string) {
    toast.success(label)
    setConfirm(undefined)
    onClose()
  }
  function failed(error: unknown) {
    setConfirm(undefined)
    setProblem(
      isVersionConflict(error)
        ? 'Someone else changed this message. Reload to see their version.'
        : isApiError(error)
          ? error.message
          : 'That could not be restored.'
    )
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>History of {record.name}</DialogTitle>
          <DialogDescription>Newest first. Opening a version changes nothing.</DialogDescription>
        </DialogHeader>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        {list.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        <ul aria-label="Revisions" className="divide-y text-sm">
          {(list.data ?? []).map((r) => (
            <li key={r.revision} className="flex flex-wrap items-center gap-2 py-2">
              <span className="font-medium">Revision {r.revision}</span>
              {r.current && <Badge>Current</Badge>}
              {r.original && <Badge variant="outline">Original</Badge>}
              <span className="flex-1 text-xs text-muted-foreground">
                {r.original
                  ? 'As first set up'
                  : `${r.createdByName ?? 'Someone'} · ${formatDateTime(r.createdAt)}`}
                {r.restoredFrom ? ` · restored from revision ${r.restoredFrom}` : ''}
              </span>
              <Button
                size="sm"
                variant="outline"
                aria-label={`Open revision ${r.revision}`}
                onClick={() => setOpen(open === r.revision ? undefined : r.revision)}
              >
                {open === r.revision ? 'Close' : 'Open'}
              </Button>
              {open === r.revision && (
                <div className="basis-full">
                  {one.data ? (
                    <>
                      {one.data.title ? <p className="font-medium">{one.data.title}</p> : null}
                      <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border bg-muted p-2 text-xs">
                        {one.data.body}
                      </pre>
                      {canManage && !r.current && (
                        <Button className="mt-2" size="sm" onClick={() => setConfirm('revision')}>
                          Restore this version
                        </Button>
                      )}
                    </>
                  ) : (
                    <p className="text-muted-foreground">Loading…</p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
        {canManage && (
          <div>
            <Button
              variant="outline"
              disabled={alreadyOriginal}
              onClick={() => setConfirm('original')}
            >
              Restore the original
            </Button>
            {alreadyOriginal && (
              <p className="mt-1 text-xs text-muted-foreground">
                It already reads as the original.
              </p>
            )}
          </div>
        )}
        <ConfirmDialog
          open={confirm === 'revision'}
          onOpenChange={(o) => !o && setConfirm(undefined)}
          title={`Restore revision ${open}?`}
          confirmLabel="Restore this version"
          pending={restore.isPending}
          onConfirm={() =>
            restore
              .mutateAsync({ revision: open ?? 0, version: record.version ?? 0 })
              .then(() => done(`Revision ${open} restored`))
              .catch(failed)
          }
        >
          <p>
            It becomes the current words as a new revision. Nothing is lost: today's words stay in
            this history. Unsaved changes on the page are replaced.
          </p>
        </ConfirmDialog>
        <ConfirmDialog
          open={confirm === 'original'}
          onOpenChange={(o) => !o && setConfirm(undefined)}
          title="Restore the original?"
          confirmLabel="Restore the original"
          pending={original.isPending}
          onConfirm={() =>
            original
              .mutateAsync(record.version ?? 0)
              .then(() => done('The original was restored'))
              .catch(failed)
          }
        >
          <p>
            The words the system came with become current again, as a new revision. Today's words
            stay in this history. Unsaved changes on the page are replaced.
          </p>
        </ConfirmDialog>
      </DialogContent>
    </Dialog>
  )
}

export default MessageEditPage
