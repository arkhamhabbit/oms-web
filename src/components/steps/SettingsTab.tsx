import * as React from 'react'
import { toast } from 'sonner'

import {
  useSaveStepSettingsMutation,
  useStepSettingsQuery,
  useStepSettingsVersionsQuery,
  useStepSwitchMutation,
  type SettingsVersion,
  type StepSettings,
} from '@/api/steps'
import { usePermissions } from '@/auth/usePermissions'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { NoticeBanner, noticeFromError, type Notice } from '@/components/common/NoticeBanner'
import { MoneyInput } from '@/components/form/MoneyInput'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { isApiError } from '@/lib/api-error'
import { formatDate, formatDateTime } from '@/lib/dates'
import { minorToMajorString } from '@/lib/money'
import {
  NOTHING_EARNED,
  SETTING_HELP,
  SETTING_LABELS,
  SIMULATED_BANNER,
  STARTS_TOMORROW,
  SWITCH_CONFIRM,
  SWITCH_OFF_MEANS,
  SWITCH_ON_MEANS,
  daysText,
  earnsNothing,
  providerText,
  startingText,
  staffName,
} from '@/lib/steps'

const rupees = (minor: number | undefined) => `₹${minorToMajorString(minor ?? 0)}`
const count = (n: number | undefined) => (n ?? 0).toLocaleString('en-IN')

/** Field names the form puts a server error beside; the rest go in the banner. */
type Field =
  | 'dailyGoalSteps'
  | 'goalBits'
  | 'goalCarrotsMinor'
  | 'claimHours'
  | 'lateDays'
  | 'plausibleMaxSteps'
  | 'correctionDays'

export function SettingsTab() {
  const settings = useStepSettingsQuery()
  const versions = useStepSettingsVersionsQuery()

  if (settings.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {isApiError(settings.error)
          ? settings.error.message
          : 'The step goal settings could not be loaded.'}
      </p>
    )
  }
  if (!settings.data) {
    return <p className="text-sm text-muted-foreground">Loading…</p>
  }
  const data = settings.data
  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <SourceBanner settings={data} />
      <SwitchCard settings={data} />
      <InEffectCard version={data.inEffect} />
      <ChangeForm
        // keyed on what is in effect and scheduled so a save hands the form the new values
        key={`${data.inEffect?.id}-${data.scheduled?.id ?? ''}`}
        settings={data}
      />
      <HistoryCard versions={versions.data ?? []} loading={versions.isLoading} />
    </div>
  )
}

function SourceBanner({ settings }: { settings: StepSettings }) {
  const none = !settings.provider || settings.provider === 'none'
  return (
    <div className="flex flex-col gap-2">
      {settings.simulated && (
        <div
          role="status"
          className="rounded-md border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-900"
        >
          {SIMULATED_BANNER}
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        {none ? providerText(settings) : `${providerText(settings)}`}
      </p>
    </div>
  )
}

function SwitchCard({ settings }: { settings: StepSettings }) {
  const { has } = usePermissions()
  const canWrite = has('steps.write')
  const toggle = useStepSwitchMutation()
  const [confirm, setConfirm] = React.useState(false)
  const [notice, setNotice] = React.useState<Notice | undefined>()
  const enabled = !!settings.enabled
  const next = !enabled

  function apply() {
    setNotice(undefined)
    toggle
      .mutateAsync({ enabled: next, version: settings.switchVersion! })
      .then(() =>
        toast.success(next ? 'Daily step goal switched on' : 'Daily step goal switched off')
      )
      .catch((error) => setNotice(noticeFromError(error, 'The step goal switch')))
      .finally(() => setConfirm(false))
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Daily step goal is <span data-testid="switch-state">{enabled ? 'on' : 'off'}</span>
        </CardTitle>
        <CardDescription>{enabled ? SWITCH_ON_MEANS : SWITCH_OFF_MEANS}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {enabled
            ? 'Turning it off takes effect at once.'
            : 'Turning it on takes effect at once, whatever the date of any scheduled change.'}
        </p>
        {settings.switchChangedAt && (
          <p className="text-xs text-muted-foreground">
            Last changed {formatDateTime(settings.switchChangedAt)}
            {settings.switchChangedBy ? ` by ${staffName(settings.switchChangedByName)}` : ''}.
          </p>
        )}
        {notice && (
          <NoticeBanner
            notice={notice}
            onReload={() => window.location.reload()}
            onDismiss={() => setNotice(undefined)}
          />
        )}
        {canWrite && (
          <div>
            <Button variant={enabled ? 'outline' : 'default'} onClick={() => setConfirm(true)}>
              {enabled ? 'Turn off' : 'Turn on'}
            </Button>
          </div>
        )}
      </CardContent>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={next ? 'Turn the daily step goal on?' : 'Turn the daily step goal off?'}
        confirmLabel={next ? 'Turn on' : 'Turn off'}
        destructive={!next}
        pending={toggle.isPending}
        onConfirm={apply}
      >
        <p>{next ? SWITCH_CONFIRM.on : SWITCH_CONFIRM.off}</p>
        <p>This takes effect at once.</p>
      </ConfirmDialog>
    </Card>
  )
}

function InEffectCard({ version }: { version: SettingsVersion | undefined }) {
  if (!version) {
    return null
  }
  const rows: [keyof typeof SETTING_HELP, string][] = [
    ['dailyGoalSteps', count(version.dailyGoalSteps)],
    ['goalBits', count(version.goalBits)],
    ['goalCarrotsMinor', rupees(version.goalCarrotsMinor)],
    ['claimHours', `${version.claimHours} h`],
    ['lateDays', daysText(version.lateDays)],
    ['plausibleMaxSteps', count(version.plausibleMaxSteps)],
    ['correctionDays', daysText(version.correctionDays)],
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>In effect today</CardTitle>
        <CardDescription>The goal and earn today's steps are judged by.</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-3 sm:grid-cols-2">
          {rows.map(([key, value]) => (
            <div key={key}>
              <dt className="text-xs text-muted-foreground">{SETTING_LABELS[key]}</dt>
              <dd className="text-base font-medium">{value}</dd>
              <p className="text-xs text-muted-foreground">{SETTING_HELP[key]}</p>
            </div>
          ))}
        </dl>
        {earnsNothing(version) && <p className="mt-3 text-sm">{NOTHING_EARNED}</p>}
      </CardContent>
    </Card>
  )
}

const asText = (n: number | undefined) => (n === undefined ? '' : String(n))

function ChangeForm({ settings }: { settings: StepSettings }) {
  const { has } = usePermissions()
  const canWrite = has('steps.write')
  const start = settings.scheduled ?? settings.inEffect
  const save = useSaveStepSettingsMutation()
  const [text, setText] = React.useState<Record<Exclude<Field, 'goalCarrotsMinor'>, string>>({
    dailyGoalSteps: asText(start?.dailyGoalSteps),
    goalBits: asText(start?.goalBits),
    claimHours: asText(start?.claimHours),
    lateDays: asText(start?.lateDays),
    plausibleMaxSteps: asText(start?.plausibleMaxSteps),
    correctionDays: asText(start?.correctionDays),
  })
  const [carrots, setCarrots] = React.useState<number | null>(start?.goalCarrotsMinor ?? 0)
  const [notice, setNotice] = React.useState<Notice | undefined>()
  const [fieldErrors, setFieldErrors] = React.useState<{ field: string; message: string }[]>([])

  const whole = (s: string) => (/^\d+$/.test(s.trim()) ? Number.parseInt(s.trim(), 10) : null)
  const values = {
    dailyGoalSteps: whole(text.dailyGoalSteps),
    goalBits: whole(text.goalBits),
    claimHours: whole(text.claimHours),
    lateDays: whole(text.lateDays),
    plausibleMaxSteps: whole(text.plausibleMaxSteps),
    correctionDays: whole(text.correctionDays),
  }
  const ready = carrots !== null && Object.values(values).every((v) => v !== null)
  const nothing = ready && values.goalBits === 0 && carrots === 0

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!ready) {
      return
    }
    setNotice(undefined)
    setFieldErrors([])
    save
      .mutateAsync({
        dailyGoalSteps: values.dailyGoalSteps!,
        goalBits: values.goalBits!,
        goalCarrotsMinor: carrots!,
        claimHours: values.claimHours!,
        lateDays: values.lateDays!,
        plausibleMaxSteps: values.plausibleMaxSteps!,
        correctionDays: values.correctionDays!,
      })
      .then((saved) =>
        toast.success(saved.scheduled ? `Saved. ${startingText(saved.scheduled)}` : 'Saved')
      )
      .catch((error) => {
        setNotice(noticeFromError(error, 'The step goal settings'))
        if (isApiError(error)) {
          setFieldErrors(error.fieldErrors)
        }
      })
  }

  const errorsFor = (field: Field) => fieldErrors.filter((e) => e.field === field)
  const numberField = (field: Exclude<Field, 'goalCarrotsMinor'>) => (
    <div key={field} className="grid gap-1.5">
      <Label htmlFor={`step-${field}`}>{SETTING_LABELS[field]}</Label>
      <Input
        id={`step-${field}`}
        inputMode="numeric"
        value={text[field]}
        onChange={(e) => setText((t) => ({ ...t, [field]: e.target.value }))}
        disabled={!canWrite}
        aria-invalid={whole(text[field]) === null ? true : undefined}
      />
      <p className="text-xs text-muted-foreground">{SETTING_HELP[field]}</p>
      {whole(text[field]) === null && (
        <p className="text-sm text-destructive">Enter a whole number.</p>
      )}
      {errorsFor(field).map((e) => (
        <p key={e.message} className="text-sm text-destructive">
          {e.message}
        </p>
      ))}
    </div>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Change the goal and earn</CardTitle>
        <CardDescription>
          {settings.scheduled
            ? `A change is already scheduled — ${startingText(settings.scheduled)} (${rupees(settings.scheduled.goalCarrotsMinor)} Carrots, ${count(settings.scheduled.dailyGoalSteps)} steps, ${count(settings.scheduled.goalBits)} Bits). Saving replaces it.`
            : 'All seven values are saved together as one version.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            {numberField('dailyGoalSteps')}
            {numberField('goalBits')}
            <div className="grid gap-1.5">
              <Label htmlFor="step-goalCarrotsMinor">{SETTING_LABELS.goalCarrotsMinor}</Label>
              <MoneyInput
                id="step-goalCarrotsMinor"
                valueMinor={carrots}
                onValueMinorChange={setCarrots}
                disabled={!canWrite}
              />
              <p className="text-xs text-muted-foreground">{SETTING_HELP.goalCarrotsMinor}</p>
              {errorsFor('goalCarrotsMinor').map((e) => (
                <p key={e.message} className="text-sm text-destructive">
                  {e.message}
                </p>
              ))}
            </div>
            {numberField('claimHours')}
            {numberField('lateDays')}
            {numberField('plausibleMaxSteps')}
            {numberField('correctionDays')}
          </div>
          {nothing && <p className="text-sm">{NOTHING_EARNED}</p>}
          {notice && (
            <NoticeBanner
              notice={notice}
              onReload={() => window.location.reload()}
              onDismiss={() => setNotice(undefined)}
            />
          )}
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{STARTS_TOMORROW}</p>
            {settings.scheduled && (
              <p className="text-sm text-muted-foreground">
                {startingText(settings.scheduled)} is already scheduled; saving replaces it.
              </p>
            )}
            {canWrite && (
              <div>
                <Button type="submit" disabled={!ready || save.isPending}>
                  Save
                </Button>
              </div>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function HistoryCard({ versions, loading }: { versions: SettingsVersion[]; loading: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>History</CardTitle>
        <CardDescription>Every version, newest first.</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No versions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 pr-3">From</th>
                  <th className="pr-3">Goal</th>
                  <th className="pr-3">Bits</th>
                  <th className="pr-3">Carrots</th>
                  <th className="pr-3">Claim</th>
                  <th className="pr-3">Late</th>
                  <th className="pr-3">Max</th>
                  <th className="pr-3">Back</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => (
                  <tr key={v.id} className="border-t">
                    <td className="py-1 pr-3">{formatDate(v.effectiveDate)}</td>
                    <td className="pr-3">{count(v.dailyGoalSteps)}</td>
                    <td className="pr-3">{count(v.goalBits)}</td>
                    <td className="pr-3">{rupees(v.goalCarrotsMinor)}</td>
                    <td className="pr-3">{v.claimHours} h</td>
                    <td className="pr-3">{v.lateDays} d</td>
                    <td className="pr-3">{count(v.plausibleMaxSteps)}</td>
                    <td className="pr-3">{v.correctionDays} d</td>
                    <td>{v.createdBy ? staffName(v.createdByName) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
