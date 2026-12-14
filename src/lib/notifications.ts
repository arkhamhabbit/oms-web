import type { components } from '@/api/schema.gen'
import { formatDateTime } from '@/lib/dates'
import type { FieldLabels } from '@/lib/field-labels'
import { titleCaseCode } from '@/lib/labels'
import { NOTIFICATION_WORDING, type NotificationType } from '@/lib/notification-wording'

export type NotificationSettings = components['schemas']['NotificationSettingsResponse']
export type NotificationSettingsRequest = components['schemas']['UpdateNotificationSettingsRequest']
export type MemberNotification = components['schemas']['NotificationResponse']
export type NotificationDelivery = components['schemas']['DeliveryResponse']
export type NotificationStatus = components['schemas']['MemberNotificationStatusResponse']

export const MEMBERS_CHOICE =
  'Members can turn Reminders and Rewards and offers off in the app. Order updates cannot be turned off by a member.'
export const QUIET_HOURS_MEANS =
  'Nothing is sent during quiet hours; a notification that is still true in the morning is sent then.'
export const CHANGES_APPLY =
  'Changes apply to notifications decided from now on. Ones already waiting keep their time, except that changing quiet hours moves them.'
export const NO_PHONE = 'No phone registered — this member receives no notifications'

// ---- The settings form ----------------------------------------------------------------------

export type TimeField = 'stepsReminderAt' | 'streakAtRiskAt' | 'quietHoursStart' | 'quietHoursEnd'
export type NumberField = 'claimExpiringLeadMinutes' | 'rewardExpiringLeadHours' | 'stepNudgeLimit'
export type TimingField = TimeField | NumberField

/** The times, in the order they are shown, under the request's own field names. */
export const TIMING_FIELDS: (
  | { key: TimeField; kind: 'time'; label: string; help: string }
  | { key: NumberField; kind: 'number'; label: string; help: string }
)[] = [
  {
    key: 'stepsReminderAt',
    kind: 'time',
    label: 'Steps reminder',
    help: 'When the steps reminder goes, India time. It must be outside quiet hours.',
  },
  {
    key: 'streakAtRiskAt',
    kind: 'time',
    label: 'Streak reminder',
    help: 'When a member whose streak is at risk is reminded, India time. It must be outside quiet hours.',
  },
  {
    key: 'claimExpiringLeadMinutes',
    kind: 'number',
    label: 'Claim reminder (minutes before)',
    help: "How long before a day's reward lapses to remind the member to claim it.",
  },
  {
    key: 'rewardExpiringLeadHours',
    kind: 'number',
    label: 'Reward expiry reminder (hours before)',
    help: 'How long before a reward expires to remind the member.',
  },
  {
    key: 'quietHoursStart',
    kind: 'time',
    label: 'Quiet hours start',
    help: 'Nothing is sent from this time, India time.',
  },
  {
    key: 'quietHoursEnd',
    kind: 'time',
    label: 'Quiet hours end',
    help: 'Sending starts again at this time, India time.',
  },
  {
    key: 'stepNudgeLimit',
    kind: 'number',
    label: 'Step reminders in a day, at most',
    help: 'Counts the steps reminder, streak at risk and claim about to lapse.',
  },
]

export const NOTIFICATION_SETTINGS_LABELS: FieldLabels = {
  ...Object.fromEntries(TIMING_FIELDS.map((f) => [f.key, f.label])),
  switches: 'Switches',
}

export interface NotificationSettingsForm {
  switches: Record<string, boolean>
  timing: Record<TimingField, string>
}

export function toSettingsForm(record: NotificationSettings): NotificationSettingsForm {
  return {
    switches: { ...record.switches },
    timing: Object.fromEntries(
      TIMING_FIELDS.map((f) => [f.key, String(record[f.key] ?? '')])
    ) as Record<TimingField, string>,
  }
}

export function wholeNumber(text: string): number | null {
  return /^\d+$/.test(text.trim()) ? Number.parseInt(text.trim(), 10) : null
}

/** The whole record with its version, or null while a number field does not hold a number. */
export function toSettingsRequest(
  form: NotificationSettingsForm,
  version: number
): NotificationSettingsRequest | null {
  const claimExpiringLeadMinutes = wholeNumber(form.timing.claimExpiringLeadMinutes)
  const rewardExpiringLeadHours = wholeNumber(form.timing.rewardExpiringLeadHours)
  const stepNudgeLimit = wholeNumber(form.timing.stepNudgeLimit)
  if (
    claimExpiringLeadMinutes === null ||
    rewardExpiringLeadHours === null ||
    stepNudgeLimit === null
  ) {
    return null
  }
  return {
    switches: form.switches,
    stepsReminderAt: form.timing.stepsReminderAt,
    streakAtRiskAt: form.timing.streakAtRiskAt,
    quietHoursStart: form.timing.quietHoursStart,
    quietHoursEnd: form.timing.quietHoursEnd,
    claimExpiringLeadMinutes,
    rewardExpiringLeadHours,
    stepNudgeLimit,
    version,
  }
}

/** The type a `switches.X` or `switches[X]` field error names, else undefined. */
export function switchOfField(field: string): string | undefined {
  return /^switches(?:\.|\[)([A-Z_]+)\]?$/.exec(field)?.[1]
}

// ---- A member's notifications ---------------------------------------------------------------

export function typeText(type: string | undefined): string {
  if (!type) {
    return ''
  }
  return NOTIFICATION_WORDING[type as NotificationType]?.label ?? titleCaseCode(type)
}

/** What became of a notification. `RELEASED` is published for the app's server, not yet sent. */
export function outcomeText(n: MemberNotification): string {
  switch (n.state) {
    case 'DECIDED':
      return 'Waiting to be sent'
    case 'HELD':
      return `Waiting until ${formatDateTime(n.releaseAt)} (quiet hours)`
    case 'RELEASED':
      return `Handed to the app to send at ${formatDateTime(n.releasedAt)}`
    case 'DROPPED':
      return `Not sent: ${n.dropMessage || titleCaseCode(n.dropReason ?? 'no reason given')}`
    default:
      return ''
  }
}

export function deliveryText({ outcome, error }: NotificationDelivery): string {
  switch (outcome) {
    case 'SENT':
      return 'Accepted by the push service'
    case 'REFUSED':
      return error ? `Refused: ${error}` : 'Refused'
    case 'NO_PHONE':
      return 'No phone'
    case 'EXPIRED':
      return 'Expired before it could be sent'
    default:
      return titleCaseCode(outcome ?? '')
  }
}

export const onOff = (value: boolean | undefined) => (value === false ? 'off' : 'on')
