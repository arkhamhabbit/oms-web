import type { SettingsVersion, StepSettings } from '@/api/steps'
import { formatDate } from '@/lib/dates'

export const SWITCH_OFF_MEANS =
  'Off: members do not see the step goal, no day is judged and nothing can be claimed. Steps that arrive are still kept.'
export const SWITCH_ON_MEANS =
  'On: members see the step goal, days are judged against it and the earn can be claimed.'

export const SIMULATED_BANNER =
  "Test feed: steps on this server are entered by hand from the console. No member's device is connected."
export const NO_PROVIDER_BANNER =
  'No step source is connected, so no member can reach the goal except by a correction.'

export const STARTS_TOMORROW =
  'This starts tomorrow (India time). Today and earlier days keep the goal and earn they had.'
export const NOTHING_EARNED = 'Reaching the goal will earn nothing; it still counts for the streak.'

/** What the provider line says. `none` is a state of its own, not a name. */
export function providerText(settings: Pick<StepSettings, 'provider' | 'simulated'>): string {
  if (!settings.provider || settings.provider === 'none') {
    return NO_PROVIDER_BANNER
  }
  return `Step source: ${settings.provider}.`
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
