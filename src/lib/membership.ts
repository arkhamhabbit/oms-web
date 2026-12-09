import type { MembershipVersionState, Tier, TierInput, TierPricingLevel } from '@/api/membership'
import { pickedFromRef, type PickedMedia } from '@/components/media/MediaPicker'

/** What each lifecycle action is allowed on — D7.11; the server refuses the rest (422). */
export function membershipActions(state: MembershipVersionState | undefined) {
  return {
    editable: state === 'DRAFT',
    publishable: state === 'DRAFT',
    withdrawable: state === 'SCHEDULED',
  }
}

/**
 * A ladder row as the editor holds it. Numeric fields are `null` while empty or unparsable, so a
 * half-typed value never clobbers itself. Carrots are held in **paise** (D3.2) and typed in
 * rupees through `MoneyInput`.
 */
export interface TierDraft {
  /** Local key only — a draft's tier ids change on every save, so the id can't key a row. */
  key: string
  code: string
  name: string
  thresholdPoints12mo: number | null
  maintainThresholdPoints: number | null
  carrotsPerFriendOrderMinor: number | null
  pricingLevel: TierPricingLevel
  freeShipping: boolean
  activeInviteLimit: number | null
  /** `#RRGGBB`; empty until chosen. The server judges the shape (D7.18). */
  colourHex: string
  /** The badge image from the media library; `null` for none. */
  badge: PickedMedia | null
}

let keyCounter = 0
function nextTierKey(): string {
  keyCounter += 1
  return `tier-${keyCounter}`
}

export function tierToDraft(tier: Tier): TierDraft {
  return {
    key: nextTierKey(),
    code: tier.code ?? '',
    name: tier.name ?? '',
    thresholdPoints12mo: tier.thresholdPoints12mo ?? 0,
    maintainThresholdPoints: tier.maintainThresholdPoints ?? 0,
    carrotsPerFriendOrderMinor: tier.carrotsPerFriendOrderMinor ?? 0,
    pricingLevel: tier.pricingLevel ?? 'MEMBER',
    freeShipping: tier.freeShipping ?? false,
    activeInviteLimit: tier.activeInviteLimit ?? 0,
    // Copy-forward is the console's job: a version is read and posted back, so the look goes with it.
    colourHex: tier.colourHex ?? '',
    // The id is what is posted back, so it survives even when no picture came with it.
    badge:
      pickedFromRef(tier.badge, tier.badgeMediaId) ??
      (tier.badgeMediaId ? { id: tier.badgeMediaId, preview: {} } : null),
  }
}

/** A blank rung for the operator to fill: reach and maintain start empty. */
export function blankTierDraft(): TierDraft {
  return {
    key: nextTierKey(),
    code: '',
    name: '',
    thresholdPoints12mo: null,
    maintainThresholdPoints: null,
    carrotsPerFriendOrderMinor: 0,
    pricingLevel: 'MEMBER',
    freeShipping: false,
    activeInviteLimit: 0,
    colourHex: '',
    badge: null,
  }
}

/**
 * The request body for a complete ladder, or `null` while any numeric field or colour is still
 * empty. A colour that is typed but malformed is sent: the server's sentence is shown beside it.
 */
export function draftsToRequest(drafts: TierDraft[]): TierInput[] | null {
  const tiers: TierInput[] = []
  for (const d of drafts) {
    if (
      d.thresholdPoints12mo === null ||
      d.maintainThresholdPoints === null ||
      d.carrotsPerFriendOrderMinor === null ||
      d.activeInviteLimit === null ||
      d.colourHex.trim() === ''
    ) {
      return null
    }
    tiers.push({
      code: d.code.trim(),
      name: d.name.trim(),
      thresholdPoints12mo: d.thresholdPoints12mo,
      maintainThresholdPoints: d.maintainThresholdPoints,
      carrotsPerFriendOrderMinor: d.carrotsPerFriendOrderMinor,
      pricingLevel: d.pricingLevel,
      freeShipping: d.freeShipping,
      activeInviteLimit: d.activeInviteLimit,
      colourHex: d.colourHex.trim(),
      badgeMediaId: d.badge?.id,
    })
  }
  return tiers
}

/**
 * The D7.15 maintain bar as a **hint only** — the server validates the whole ladder on every
 * save and again at publish, and its sentence is what the operator sees on refusal. The first
 * tier (index 0) has nothing to drop to, so its maintain is 0; every other is
 * `0 < maintain < reach`. Returns the hint, or `undefined` when fine or not yet a number.
 */
export function maintainHint(
  index: number,
  maintain: number | null,
  reach: number | null
): string | undefined {
  if (maintain === null) {
    return undefined
  }
  if (index === 0) {
    return maintain === 0 ? undefined : 'The first tier has nothing to drop to — its maintain is 0.'
  }
  if (maintain <= 0) {
    return 'Must be more than 0.'
  }
  if (reach !== null && maintain >= reach) {
    return `Must be below the reach threshold (${reach.toLocaleString('en-IN')}).`
  }
  return undefined
}

/**
 * A whole non-negative number from a text field; `null` for empty or anything else. Digits
 * only — never `Number()` — so "1e3" or "12.5" can't slip through as a points figure.
 */
export function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim().replace(/,/g, '')
  return /^\d{1,15}$/.test(trimmed) ? Number.parseInt(trimmed, 10) : null
}

// --- Changing a member's tier by hand (D7.19) ----------------------------------------------------

export const TIER_RULES_SENTENCE =
  'The usual rules carry on from this tier: earning Bits still moves the member up, and at the end of their cycle the keep-or-drop rule applies as for anyone.'
export const TIER_LOWER_SENTENCE = 'Rewards they already hold are kept.'
export const TIER_CONFLICT_SENTENCE =
  "This member's tier changed while you were looking. Check it and try again."

interface RankedTier {
  code?: string
  name?: string
  rank?: number
}

/** The tiers a rise passes through, the target included, lowest first. */
export function tiersReached(tiers: RankedTier[], fromRank: number, toRank: number): RankedTier[] {
  return tiers
    .filter((t) => (t.rank ?? 0) > fromRank && (t.rank ?? 0) <= toRank)
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
}

/** What setting `target` does beyond the usual rules: a rise names the tiers passed. */
export function tierChangeSentence(
  tiers: RankedTier[],
  current: RankedTier | undefined,
  target: RankedTier | undefined
): string | undefined {
  if (!target || (target.rank ?? 0) === (current?.rank ?? 0)) {
    return undefined
  }
  if ((target.rank ?? 0) < (current?.rank ?? 0)) {
    return TIER_LOWER_SENTENCE
  }
  const passed = tiersReached(tiers, current?.rank ?? 0, target.rank ?? 0)
  const names = passed.map((t) => t.name ?? t.code).join(', ')
  return `Moving a member up counts as reaching every tier on the way — they will be given the tier rewards of ${names || 'any tier rewards that are on'}.`
}
