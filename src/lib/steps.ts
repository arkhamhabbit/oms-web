import type {
  SettingsVersion,
  StepConnectionEvent,
  StepCorrection,
  StepDay,
  StepReading,
  StepSettings,
  StepStatus,
} from '@/api/steps'
import { formatDate, formatDateTime } from '@/lib/dates'

export const SWITCH_OFF_MEANS =
  'Off: members do not see the step goal, no day is judged and nothing can be claimed. Steps that arrive are still kept.'
export const SWITCH_ON_MEANS =
  'On: members see the step goal, days are judged against it and the earn can be claimed.'

export const DEVICE_SOURCE =
  "Steps come from members' own phones (Health Connect on Android, Apple Health on iPhone)."
const TEST_FEED_USE =
  "the team can enter steps by hand from a member's page. This is never on with live payments."
/** The test feed running beside members' phones. */
export const TEST_FEED_ALSO_BANNER = `Test feed is also on: ${TEST_FEED_USE}`
/** The test feed as the only source. */
export const TEST_FEED_BANNER = `Test feed is on: ${TEST_FEED_USE}`
export const PHONES_CANNOT_CONNECT = "Members' phones cannot connect on this server."
export const NO_PROVIDER_BANNER =
  'No step source is connected, so no member can reach the goal except by a correction.'

export const STARTS_TOMORROW =
  'This starts tomorrow (India time). Today and earlier days keep the goal and earn they had.'
export const NOTHING_EARNED = 'Reaching the goal will earn nothing; it still counts for the streak.'

/** What the provider line says. `none` is a state of its own, not a name. */
export function providerText({ provider }: Pick<StepSettings, 'provider'>): string {
  switch (provider) {
    case 'device':
      return DEVICE_SOURCE
    case 'simulated':
      return PHONES_CANNOT_CONNECT
    case undefined:
    case '':
    case 'none':
      return NO_PROVIDER_BANNER
    default:
      return `Step source: ${provider}.`
  }
}

export function earnsNothing(v: Pick<SettingsVersion, 'goalBits' | 'goalCarrotsMinor'>): boolean {
  return (v.goalBits ?? 0) === 0 && (v.goalCarrotsMinor ?? 0) === 0
}

/** "Starting 10 Dec 2026" for a version waiting for its date. */
export function startingText(v: Pick<SettingsVersion, 'effectiveDate'>): string {
  return `Starting ${formatDate(v.effectiveDate)}`
}

export const SWITCH_CONFIRM = {
  on: 'Members will see the step goal at once, and days are judged against it from now. A day whose steps already met the goal while it was off is counted at its next reading.',
  off: 'Members will stop seeing the step goal at once. No day is judged and nothing can be claimed. Steps that arrive are still kept.',
}

/** One line of explanation for each setting, in the order they are shown. */
export const SETTING_HELP = {
  dailyGoalSteps: 'Steps a member must take in an India day for the day to count as a goal day.',
  goalBits: 'Bits a member earns for reaching the goal. They count towards the tier.',
  goalCarrotsMinor: 'Carrots (in rupees) a member earns for reaching the goal.',
  claimHours:
    'Hours a member has to claim the earn, from the moment the goal is recorded as reached.',
  lateDays:
    'Days after a day that its step data is still accepted. Later data is stored but changes nothing.',
  plausibleMaxSteps:
    'The most steps one day can plausibly hold. A reading above it is ignored and flagged.',
  correctionDays: 'How many days back the team may add or remove a goal day.',
} as const

export const SETTING_LABELS: Record<keyof typeof SETTING_HELP, string> = {
  dailyGoalSteps: 'Goal (steps)',
  goalBits: 'Bits earned',
  goalCarrotsMinor: 'Carrots earned (₹)',
  claimHours: 'Hours to claim',
  lateDays: 'Days late data is accepted',
  plausibleMaxSteps: 'Plausible daily maximum (steps)',
  correctionDays: 'Days back a correction may reach',
}

// ---- Streak milestones -------------------------------------------------------------------

export const MILESTONE_REWARD_HELP =
  "A milestone's reward must be 'given by hand or milestone only', so members get it only by reaching the streak. Create one in Rewards first."
export const MILESTONE_NAME_HELP =
  "Shown to members in place of '7-day streak', for example '1 Week Streak'."
export const MILESTONE_ONCE =
  'Each member is paid a milestone once, ever — not again on a later streak.'
export const MILESTONE_REMOVE_WARNING =
  "Members who were owed this milestone's reward and have not received it will not get it."
export const MILESTONE_ENDED_REWARD =
  'Its reward is ended — members reaching it are recorded as missed until you give it another reward.'

export function dayCountChangeWarning(n: number): string {
  return `Members count towards this milestone from now. Anyone already past ${n} days gets it the next time their streak reaches ${n}.`
}

/** "3-day", "3-day and 7-day", "3-day, 7-day and 30-day". */
function dayList(counts: number[]): string {
  const parts = [...counts].sort((a, b) => a - b).map((n) => `${n}-day`)
  return parts.length <= 1
    ? parts.join('')
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

/** What a reward shows when a streak milestone gives it; empty when none does. */
export function usedByText(counts: number[] | undefined): string {
  if (!counts || counts.length === 0) {
    return ''
  }
  return `Used by the ${dayList(counts)} milestone${counts.length > 1 ? 's' : ''}`
}

/** The warning before ending a reward a milestone gives. */
export function endUsedByWarning(counts: number[] | undefined): string {
  return counts && counts.length > 0
    ? `${usedByText(counts)}. Members reaching ${counts.length > 1 ? 'them' : 'it'} will be recorded as missed until you give ${counts.length > 1 ? 'them' : 'it'} another reward.`
    : ''
}

/** A staff member's name where the page says who did something; the id is never shown. */
export const FORMER_MEMBER = 'a former member'
export const FORMER_TEAM_MEMBER = 'a former team member'
export function staffName(name: string | null | undefined): string {
  return name?.trim() ? name : FORMER_TEAM_MEMBER
}

export const AWARD_STATUS_TEXT = {
  PAID: 'Paid',
  MISSED: 'Missed',
  CANCELLED: 'Cancelled',
} as const

// ---- A member's steps --------------------------------------------------------------------

/** The India calendar date today, as YYYY-MM-DD. */
export function indiaToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10)
}

/** First and last date of the month holding `date` (YYYY-MM-DD). */
export function monthBounds(date: string): { from: string; to: string } {
  const [y, m] = date.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const mm = String(m).padStart(2, '0')
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, '0')}` }
}

/** The month before or after the one holding `date`, as a date inside it. */
export function shiftMonth(date: string, by: number): string {
  const [y, m] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1 + by, 1))
  return next.toISOString().slice(0, 10)
}

export function monthLabel(date: string): string {
  const [y, m] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** What became of a day's earn, in words. */
export function earnStateText(day: Pick<StepDay, 'earnState' | 'claimBy'>): string {
  switch (day.earnState) {
    case 'CLAIMABLE':
      return `Can be claimed until ${formatDateTime(day.claimBy)}`
    case 'CLAIMED':
      return 'Claimed'
    case 'LAPSED':
      return 'Not claimed in time'
    case 'WITHDRAWN':
      return 'Removed by the team'
    default:
      return 'Nothing to claim'
  }
}

export const READING_OUTCOME_TEXT: Record<NonNullable<StepReading['outcome']>, string> = {
  APPLIED: 'Counted',
  NOT_NEWER: 'Not newer than what we had',
  IMPLAUSIBLE: 'Above the daily maximum — ignored',
  TOO_LATE: 'Too late',
  FUTURE: 'Future date',
}

export function readingOutcomeText(outcome: StepReading['outcome']): string {
  return outcome ? READING_OUTCOME_TEXT[outcome] : ''
}

export function addDayConfirm(claimHours: number | undefined): string {
  return `This counts as a day the goal was reached. It counts for the streak, and the member can claim that day's earn for ${claimHours ?? ''} hours from now. If it completes a milestone, the reward is handed out.`
}
export const REMOVE_DAY_CONFIRM =
  "This day stops counting for the streak, and stays removed even if new step data arrives. If its earn was claimed, it is taken back from the member's balance. A milestone reward already handed out is kept — revoke it in Rewards if needed."

/** The outcome of a removal, in words. */
export function reversalText(outcome: StepCorrection['reversalOutcome']): string {
  switch (outcome) {
    case 'REVERSED':
      return "The claimed credit was taken back from the member's balance."
    case 'NOT_COVERED':
      return 'The credit had already been spent and was not taken back.'
    case 'NOT_CLAIMED':
      return 'Nothing had been claimed, so there was nothing to take back.'
    default:
      return ''
  }
}

// ---- The phone connection ----------------------------------------------------------------

type Platform = NonNullable<StepStatus['platform']>

export const PLATFORM_TEXT: Record<Platform, string> = {
  HEALTH_CONNECT: 'Health Connect',
  HEALTHKIT: 'Apple Health',
}

/** One line of the connection history, without its time and reason. */
export function connectionEventText(event: StepConnectionEvent): string {
  const app = event.platform ? PLATFORM_TEXT[event.platform] : ''
  const what =
    event.action === 'CONNECTED'
      ? `Connected${app ? ` with ${app}` : ''}`
      : event.action === 'PLATFORM_CHANGED'
        ? `Changed to ${app}`
        : 'Disconnected'
  return `${what} by ${event.actorKind === 'TEAM' ? staffName(event.actorName) : 'the member'}`
}

/** Where a reading came from; an unknown provider is shown by its own name. */
export function readingOriginText(provider: string): string {
  return provider === 'device' ? 'Phone' : provider === 'simulated' ? 'Test feed' : provider
}

/**
 * Whether to say a member's steps were entered by the test feed: not connected, at least one
 * test-feed reading and none from a phone.
 */
export function enteredByTestFeed(connected: boolean, readings: StepReading[]): boolean {
  return (
    !connected &&
    readings.some((r) => r.provider === 'simulated') &&
    !readings.some((r) => r.provider === 'device')
  )
}

export const ENTERED_BY_TEST_FEED = 'Steps on this account were entered by the test feed.'
export const DISCONNECT_CONFIRM =
  "This stops this member's phone from sending steps. Days, streaks and rewards they already have are kept. The member can connect again from the app."

export const TEST_FEED_NOTE =
  'A test tool: this enters steps on a test server by hand. A real member app never does this.'

/** "1 day", "2 days". */
export function daysText(n: number | undefined): string {
  const v = n ?? 0
  return `${v} ${v === 1 ? 'day' : 'days'}`
}
